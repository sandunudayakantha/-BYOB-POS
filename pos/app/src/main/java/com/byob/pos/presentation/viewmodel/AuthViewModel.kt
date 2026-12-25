package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.security.TokenStore
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.AuthUser
import com.byob.pos.domain.model.Branch
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed class AuthState {
    object Idle : AuthState()
    object Loading : AuthState()
    data class BranchSelect(val user: AuthUser, val branches: List<Branch>) : AuthState()
    object Authenticated : AuthState()
    data class Error(val message: String) : AuthState()
}

class AuthViewModel(
    private val repository: PosRepository,
    private val tokenStore: TokenStore
) : ViewModel() {

    private val _state = MutableStateFlow<AuthState>(
        if (tokenStore.getAccessToken() != null && tokenStore.getBranchId() != -1) {
            AuthState.Authenticated
        } else {
            AuthState.Idle
        }
    )
    val state: StateFlow<AuthState> = _state.asStateFlow()

    fun login(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _state.value = AuthState.Error("Email and password required")
            return
        }
        viewModelScope.launch {
            _state.value = AuthState.Loading
            repository.login(email, password)
                .onSuccess { user ->
                    val isPrivileged = user.role == "SUPER_ADMIN" || user.role == "RESTAURANT_OWNER"
                    // Fast-path: user locked to a single assigned branch skips BranchSelect immediately
                    if (!isPrivileged && user.branchIds.size == 1) {
                        tokenStore.saveBranchId(user.branchIds.first())
                        _state.value = AuthState.Authenticated
                        return@onSuccess
                    }
                    repository.getBranches()
                        .onSuccess { allBranches ->
                            val allowedBranches = if (!isPrivileged && user.branchIds.isNotEmpty()) {
                                allBranches.filter { it.id in user.branchIds }
                            } else {
                                allBranches
                            }
                            if (allowedBranches.size == 1) {
                                tokenStore.saveBranchId(allowedBranches.first().id)
                                _state.value = AuthState.Authenticated
                            } else {
                                _state.value = AuthState.BranchSelect(user, allowedBranches)
                            }
                        }
                        .onFailure { _state.value = AuthState.Error(it.message ?: "Failed to load branches") }
                }
                .onFailure { _state.value = AuthState.Error(it.message ?: "Login failed") }
        }
    }

    fun selectBranch(branch: Branch) {
        tokenStore.saveBranchId(branch.id)
        _state.value = AuthState.Authenticated
    }

    fun logout() {
        viewModelScope.launch {
            repository.logout()
            _state.value = AuthState.Idle
        }
    }

    fun isLoggedIn(): Boolean =
        tokenStore.getAccessToken() != null && tokenStore.getBranchId() != -1

    fun getBaseUrl(): String = tokenStore.getBaseUrl()

    fun saveBaseUrl(url: String): Boolean {
        if (url.isBlank()) return true
        return runCatching { tokenStore.saveBaseUrl(url) }
            .onFailure { _state.value = AuthState.Error(it.message ?: "Invalid server URL") }
            .isSuccess
    }

    fun clearError() { _state.value = AuthState.Idle }
}
