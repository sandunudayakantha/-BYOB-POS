.PHONY: test-backend test-frontend test-android test-e2e test-all

JAVA_HOME_MAC ?= /Applications/Android Studio.app/Contents/jbr/Contents/Home

test-backend:
	cd backend && .venv/bin/pytest -q

test-frontend:
	cd frontend && npm run arch:check && npx tsc --noEmit && npm test && npm run build

test-android:
	JAVA_HOME="$(JAVA_HOME_MAC)" ./pos/gradlew -p pos testDebugUnitTest assembleDebug

test-e2e:
	cd frontend && npm run test:e2e

test-all: test-backend test-frontend test-android test-e2e
