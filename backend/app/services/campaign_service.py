from datetime import datetime, timezone
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.core.crypto import decrypt_secret, encrypt_secret, mask_secret
from app.core.exceptions import AuthorizationException, BadRequestException, NotFoundException
from app.models.branch import Branch
from app.models.campaign import RestaurantSmsSettings, SmsCampaign, SmsCampaignRecipient
from app.models.enums import UserRole
from app.models.pos import Customer
from app.models.user import User
from app.schemas.campaign import (
    AdminRestaurantSmsSettingsUpdateRequest,
    RestaurantSmsSettingsUpdateRequest,
    SmsCampaignCreateRequest,
)
from app.services.sms_service import calculate_sms_segments, normalize_lk_phone, sms_service

BATCH_SIZE = 50


class CampaignService:
    def _verify_branch_access(self, db: Session, branch_id: int, current_user: User) -> Branch:
        branch = (
            db.query(Branch)
            .filter(Branch.id == branch_id, Branch.is_deleted == False)
            .first()
        )
        if not branch:
            raise NotFoundException("Branch not found")
        if current_user.role != UserRole.SUPER_ADMIN.value:
            if branch.restaurant_id != current_user.restaurant_id:
                raise AuthorizationException("You do not have access to this branch")
        return branch

    def _get_or_init_sms_settings(self, db: Session, restaurant_id: int) -> RestaurantSmsSettings | None:
        return (
            db.query(RestaurantSmsSettings)
            .filter(RestaurantSmsSettings.restaurant_id == restaurant_id)
            .first()
        )

    def resolve_campaign_credentials(
        self, db: Session, restaurant_id: int
    ) -> dict[str, str | None]:
        """Hybrid SaaS Model 3 resolution:
        - If sms_mode == 'PLATFORM': use platform token + tenant's assigned Sender ID (quota-enforced) -> mode='platform_managed'
        - Else if tenant has own Text.lk API token + Sender ID -> mode='tenant'
        - Else if Super Admin enabled allow_platform_sms_fallback + tenant has Sender ID + platform token -> mode='platform_fallback'
        - Else -> mode='unconfigured' (NEVER silently send another business's promos as platform sender ID!)
        """
        cfg = self._get_or_init_sms_settings(db, restaurant_id)
        if cfg:
            tenant_sender = (cfg.sms_sender_id or "").strip()
            if cfg.sms_mode == "PLATFORM":
                plat_token = sms_service.get_platform_token()
                if plat_token and tenant_sender:
                    return {
                        "mode": "platform_managed",
                        "token": plat_token,
                        "sender_id": tenant_sender,
                    }
                return {"mode": "unconfigured", "token": None, "sender_id": tenant_sender}

            tenant_token = decrypt_secret(cfg.sms_api_token_encrypted).strip()
            if tenant_token and tenant_sender:
                return {"mode": "tenant", "token": tenant_token, "sender_id": tenant_sender}
            if cfg.allow_platform_sms_fallback and tenant_sender:
                plat_token = sms_service.get_platform_token()
                if plat_token:
                    return {
                        "mode": "platform_fallback",
                        "token": plat_token,
                        "sender_id": tenant_sender,
                    }
        return {"mode": "unconfigured", "token": None, "sender_id": ""}

    def get_sms_settings(self, db: Session, current_user: User, restaurant_id: int | None = None) -> dict:
        rid = restaurant_id if (current_user.role == UserRole.SUPER_ADMIN.value and restaurant_id) else current_user.restaurant_id
        if not rid:
            raise BadRequestException("No active restaurant context")
        cfg = self._get_or_init_sms_settings(db, rid)
        resolved = self.resolve_campaign_credentials(db, rid)
        decrypted = decrypt_secret(cfg.sms_api_token_encrypted) if cfg else ""
        return {
            "restaurant_id": rid,
            "sms_provider": cfg.sms_provider if cfg else "TEXTLK",
            "sms_mode": cfg.sms_mode if cfg else "TENANT",
            "sms_sender_id": cfg.sms_sender_id if cfg else "",
            "has_api_token": bool(decrypted),
            "masked_api_token": mask_secret(decrypted) if decrypted else "",
            "allow_platform_sms_fallback": bool(cfg.allow_platform_sms_fallback) if cfg else False,
            "platform_sms_quota": int(cfg.platform_sms_quota) if cfg else 0,
            "platform_sms_used": int(cfg.platform_sms_used) if cfg else 0,
            "mode": str(resolved["mode"]),
        }

    def update_sms_settings(
        self,
        db: Session,
        current_user: User,
        payload: RestaurantSmsSettingsUpdateRequest,
        restaurant_id: int | None = None,
    ) -> dict:
        is_super_admin = current_user.role == UserRole.SUPER_ADMIN.value
        rid = restaurant_id if (is_super_admin and restaurant_id) else current_user.restaurant_id
        if not rid:
            raise BadRequestException("No active restaurant context")

        cfg = self._get_or_init_sms_settings(db, rid)
        if not cfg:
            cfg = RestaurantSmsSettings(restaurant_id=rid, sms_provider="TEXTLK")
            db.add(cfg)

        if not is_super_admin and cfg.sms_mode == "PLATFORM":
            raise AuthorizationException(
                "SMS gateway is managed by the platform administrator for your restaurant."
            )

        cfg.sms_sender_id = (payload.sms_sender_id or "").strip()
        if payload.clear_api_token:
            cfg.sms_api_token_encrypted = ""
        elif payload.sms_api_token and payload.sms_api_token.strip():
            cfg.sms_api_token_encrypted = encrypt_secret(payload.sms_api_token.strip())

        if payload.allow_platform_sms_fallback is not None:
            if not is_super_admin:
                raise AuthorizationException("Only Super Admin can change platform SMS fallback")
            cfg.allow_platform_sms_fallback = payload.allow_platform_sms_fallback

        db.commit()
        db.refresh(cfg)
        return self.get_sms_settings(db, current_user, restaurant_id=rid)

    def admin_update_sms_settings(
        self,
        db: Session,
        current_user: User,
        restaurant_id: int,
        payload: AdminRestaurantSmsSettingsUpdateRequest,
    ) -> dict:
        cfg = self._get_or_init_sms_settings(db, restaurant_id)
        if not cfg:
            cfg = RestaurantSmsSettings(restaurant_id=restaurant_id, sms_provider="TEXTLK")
            db.add(cfg)
        cfg.sms_mode = payload.sms_mode
        cfg.sms_sender_id = (payload.sms_sender_id or "").strip()
        cfg.allow_platform_sms_fallback = bool(payload.allow_platform_sms_fallback)
        db.commit()
        db.refresh(cfg)
        return self.get_sms_settings(db, current_user, restaurant_id=restaurant_id)

    def admin_refill_sms_quota(
        self,
        db: Session,
        current_user: User,
        restaurant_id: int,
        units: int,
    ) -> dict:
        if units <= 0:
            raise BadRequestException("Refill units must be greater than zero")
        cfg = self._get_or_init_sms_settings(db, restaurant_id)
        if not cfg:
            cfg = RestaurantSmsSettings(
                restaurant_id=restaurant_id,
                sms_provider="TEXTLK",
                sms_mode="PLATFORM",
            )
            db.add(cfg)
            db.flush()
        cfg.platform_sms_quota = int(cfg.platform_sms_quota or 0) + int(units)
        db.commit()
        db.refresh(cfg)
        return self.get_sms_settings(db, current_user, restaurant_id=restaurant_id)

    def _format_campaign(self, c: SmsCampaign) -> dict:
        return {
            "id": c.id,
            "branch_id": c.branch_id,
            "name": c.name,
            "message": c.message,
            "sender_id": c.sender_id or "",
            "status": c.status,
            "recipient_count": c.recipient_count,
            "sent_count": c.sent_count,
            "failed_count": c.failed_count,
            "created_by_id": c.created_by_id,
            "sent_at": c.sent_at,
            "created_at": c.created_at,
        }

    def get_balance(self, db: Session, current_user: User, restaurant_id: int | None = None) -> dict:
        rid = restaurant_id if (current_user.role == UserRole.SUPER_ADMIN.value and restaurant_id) else current_user.restaurant_id
        if not rid:
            return {"configured": False, "remaining_units": None, "sender_id": "", "mode": "unconfigured", "error": None}
        creds = self.resolve_campaign_credentials(db, rid)
        if creds["mode"] == "unconfigured":
            return {
                "configured": False,
                "remaining_units": None,
                "sender_id": creds["sender_id"] or "",
                "mode": "unconfigured",
                "error": "Configure your Text.lk Sender ID and API token in SMS Settings.",
            }
        if creds["mode"] == "platform_managed":
            cfg = self._get_or_init_sms_settings(db, rid)
            return {
                "configured": True,
                "remaining_units": str(int(cfg.platform_sms_quota or 0)) if cfg else "0",
                "sender_id": creds["sender_id"] or "",
                "mode": "platform_managed",
                "error": None,
            }
        bal = sms_service.get_balance(
            token=creds["token"],
            sender_id=creds["sender_id"],
            allow_env_fallback=False,
        )
        bal["mode"] = creds["mode"]
        return bal

    def list_audience(
        self,
        db: Session,
        current_user: User,
        branch_id: int,
        search: str | None = None,
        skip: int = 0,
        limit: int = 50,
    ) -> dict:
        branch = self._verify_branch_access(db, branch_id, current_user)
        q = db.query(Customer).filter(
            Customer.restaurant_id == branch.restaurant_id,
            Customer.branch_id == branch.id,
            Customer.is_deleted == False,
            Customer.is_active == True,
            Customer.sms_opt_in == True,
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            q = q.filter(or_(Customer.name.ilike(term), Customer.phone.ilike(term)))

        total = q.count()
        rows = q.order_by(Customer.name.asc(), Customer.id.asc()).offset(skip).limit(limit).all()
        return {
            "items": [
                {
                    "id": c.id,
                    "name": c.name,
                    "phone": c.phone,
                    "normalized_phone": normalize_lk_phone(c.phone),
                    "sms_opt_in": bool(c.sms_opt_in),
                    "is_active": bool(c.is_active),
                }
                for c in rows
            ],
            "total": total,
            "skip": skip,
            "limit": limit,
        }

    def list_campaigns(
        self,
        db: Session,
        current_user: User,
        branch_id: int,
        skip: int = 0,
        limit: int = 20,
    ) -> dict:
        branch = self._verify_branch_access(db, branch_id, current_user)
        q = db.query(SmsCampaign).filter(
            SmsCampaign.restaurant_id == branch.restaurant_id,
            SmsCampaign.branch_id == branch.id,
            SmsCampaign.is_deleted == False,
        )
        total = q.count()
        rows = q.order_by(SmsCampaign.created_at.desc(), SmsCampaign.id.desc()).offset(skip).limit(limit).all()
        return {
            "items": [self._format_campaign(c) for c in rows],
            "total": total,
            "skip": skip,
            "limit": limit,
        }

    def get_campaign_detail(
        self, db: Session, current_user: User, campaign_id: int
    ) -> dict:
        c = (
            db.query(SmsCampaign)
            .filter(SmsCampaign.id == campaign_id, SmsCampaign.is_deleted == False)
            .first()
        )
        if not c:
            raise NotFoundException("Campaign not found")
        self._verify_branch_access(db, c.branch_id, current_user)
        data = self._format_campaign(c)
        data["recipients"] = [
            {
                "id": r.id,
                "customer_id": r.customer_id,
                "customer_name": r.customer_name_snapshot,
                "phone": r.phone_snapshot,
                "status": r.status,
                "provider_message_id": r.provider_message_id,
                "error_message": r.error_message,
                "sent_at": r.sent_at,
            }
            for r in sorted(c.recipients, key=lambda x: x.id)
        ]
        return data

    def create_campaign(
        self, db: Session, current_user: User, payload: SmsCampaignCreateRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        creds = self.resolve_campaign_credentials(db, branch.restaurant_id)
        if payload.send_now and creds["mode"] == "unconfigured":
            raise BadRequestException(
                "Please configure your restaurant's Text.lk Sender ID and API token in SMS Settings before sending campaigns."
            )

        q = db.query(Customer).filter(
            Customer.restaurant_id == branch.restaurant_id,
            Customer.branch_id == branch.id,
            Customer.is_deleted == False,
            Customer.is_active == True,
            Customer.sms_opt_in == True,
        )
        if not payload.send_to_all_opted_in:
            if not payload.customer_ids:
                raise BadRequestException("Select at least one opted-in customer")
            q = q.filter(Customer.id.in_(payload.customer_ids))

        customers = q.all()
        if not customers:
            raise BadRequestException("No opted-in active customers found in the selected branch")

        deduped_recipients: list[tuple[Customer, str]] = []
        seen_phones: set[str] = set()
        for cust in customers:
            norm = normalize_lk_phone(cust.phone)
            if not norm or norm in seen_phones:
                continue
            seen_phones.add(norm)
            deduped_recipients.append((cust, norm))

        if not deduped_recipients:
            raise BadRequestException("No valid phone numbers found for the selected customers")

        campaign = SmsCampaign(
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            name=payload.name,
            message=payload.message,
            sender_id=creds["sender_id"] or "",
            status="DRAFT",
            recipient_count=len(deduped_recipients),
            sent_count=0,
            failed_count=0,
            created_by_id=current_user.id,
        )
        db.add(campaign)
        db.flush()

        for cust, norm_phone in deduped_recipients:
            db.add(
                SmsCampaignRecipient(
                    campaign_id=campaign.id,
                    customer_id=cust.id,
                    customer_name_snapshot=cust.name,
                    phone_snapshot=norm_phone,
                    status="PENDING",
                )
            )
        db.commit()
        db.refresh(campaign)

        if payload.send_now:
            return self.send_campaign(db, current_user, campaign.id)
        return self.get_campaign_detail(db, current_user, campaign.id)

    def send_campaign(
        self, db: Session, current_user: User, campaign_id: int
    ) -> dict:
        campaign = (
            db.query(SmsCampaign)
            .filter(SmsCampaign.id == campaign_id, SmsCampaign.is_deleted == False)
            .first()
        )
        if not campaign:
            raise NotFoundException("Campaign not found")
        self._verify_branch_access(db, campaign.branch_id, current_user)

        creds = self.resolve_campaign_credentials(db, campaign.restaurant_id)
        if creds["mode"] == "unconfigured":
            raise BadRequestException(
                "Please configure your restaurant's Text.lk Sender ID and API token in SMS Settings before sending campaigns."
            )

        targets = [r for r in campaign.recipients if r.status in ("PENDING", "FAILED")]
        if not targets:
            raise BadRequestException("No pending or failed recipients left to send")

        uses_platform_quota = creds["mode"] == "platform_managed"
        segments_per_msg = max(1, calculate_sms_segments(campaign.message))
        needed_units = len(targets) * segments_per_msg
        cfg = self._get_or_init_sms_settings(db, campaign.restaurant_id) if uses_platform_quota else None
        if uses_platform_quota:
            remaining = int(cfg.platform_sms_quota or 0) if cfg else 0
            if needed_units > remaining:
                raise BadRequestException(
                    f"Insufficient SMS quota (needed {needed_units} units, remaining {remaining}). Please contact platform admin to refill."
                )

        campaign.status = "SENDING"
        campaign.sender_id = creds["sender_id"] or campaign.sender_id
        db.flush()

        now = datetime.now(timezone.utc)
        for i in range(0, len(targets), BATCH_SIZE):
            chunk = targets[i : i + BATCH_SIZE]
            phones = [r.phone_snapshot for r in chunk]
            result = sms_service.send_bulk_sms(
                phones,
                campaign.message,
                token=creds["token"],
                sender_id=creds["sender_id"],
                allow_env_fallback=False,
            )

            if result["ok"]:
                uid = None
                data = result.get("data")
                if isinstance(data, dict):
                    raw_uid = data.get("uid") or data.get("id")
                    if raw_uid is not None:
                        uid = str(raw_uid)
                for r in chunk:
                    r.status = "SENT"
                    r.provider_message_id = uid
                    r.error_message = None
                    r.sent_at = now
                if uses_platform_quota and cfg:
                    chunk_units = len(chunk) * segments_per_msg
                    cfg.platform_sms_quota = max(0, int(cfg.platform_sms_quota or 0) - chunk_units)
                    cfg.platform_sms_used = int(cfg.platform_sms_used or 0) + chunk_units
            else:
                err_msg = (result.get("error") or "Failed to send SMS")[:500]
                for r in chunk:
                    r.status = "FAILED"
                    r.error_message = err_msg

        sent_count = sum(1 for r in campaign.recipients if r.status == "SENT")
        failed_count = sum(1 for r in campaign.recipients if r.status == "FAILED")
        campaign.sent_count = sent_count
        campaign.failed_count = failed_count
        campaign.sent_at = now
        if sent_count > 0 and failed_count == 0:
            campaign.status = "SENT"
        elif sent_count > 0 and failed_count > 0:
            campaign.status = "PARTIAL"
        else:
            campaign.status = "FAILED"

        db.commit()
        db.refresh(campaign)
        return self.get_campaign_detail(db, current_user, campaign.id)


campaign_service = CampaignService()
