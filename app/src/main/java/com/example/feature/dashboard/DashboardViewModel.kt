package com.example.feature.dashboard

import android.app.Application
import android.content.Context
import android.net.Uri
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.common.OperationType
import com.example.core.common.UiState
import com.example.core.common.ValidationUtils
import com.example.core.common.handleFirestoreError
import com.example.core.network.api.BackendPublicUserDto
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.UpdateStudentProfileRequestDto
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.core.ui.BannerTone
import com.example.data.local.FastJsonCache
import com.example.data.local.OfflineCoreProvider
import com.example.data.repository.AuthRepository
import com.example.data.repository.StudentAvatarRepository
import com.example.data.repository.UserRepository
import com.example.domain.model.AccountStatus
import com.example.domain.model.LearningLevel
import com.example.domain.model.UserProfile
import com.example.domain.model.UserSession
import com.example.feature.auth.AuthPreferences
import com.google.firebase.Firebase
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable

data class DashboardActionState(
    val isBusy: Boolean = false,
    val bannerMessage: String? = null,
    val bannerTone: BannerTone = BannerTone.INFO,
    val backendSyncError: String? = null,
    val isSyncingBackend: Boolean = false,
    val avatarUrl: String? = null,
    val isUploadingAvatar: Boolean = false,
    val backendUsername: String? = null,
    val isVerificationBusy: Boolean = false,
    val isEmailVerifiedOverride: Boolean? = null
)

@Serializable
private data class CachedProfileSnapshot(
    val userId: String = "",
    val email: String = "",
    val displayName: String = "",
    val username: String = "",
    val authProvider: String = "password",
    val emailVerified: Boolean = false,
    val learningLevel: String = LearningLevel.Beginner.name,
    val dailyGoalMinutes: Long = 20L,
    val banglaExplanations: Boolean = true,
    val accountStatus: String = AccountStatus.ACTIVE.name,
    val currentDay: Long = 1L,
    val streakDays: Long = 1L
)

class DashboardViewModel(
    private val app: Application,
    private val userRepository: UserRepository,
    private val authRepository: AuthRepository,
    val currentUserId: String
) : ViewModel() {

    private val _actionState = MutableStateFlow(DashboardActionState())
    val actionState: StateFlow<DashboardActionState> = _actionState.asStateFlow()

    val currentSessionId: String = ValidationUtils.currentDeviceSessionId()

    private fun buildImmediateProfile(): UserProfile {
        val cached = FastJsonCache.get<CachedProfileSnapshot>(app, currentUserId, CACHE_KEY_PROFILE)
        if (cached != null && cached.userId == currentUserId) {
            return UserProfile(
                id = currentUserId,
                userId = cached.userId,
                email = cached.email,
                displayName = cached.displayName,
                username = cached.username,
                authProvider = cached.authProvider,
                emailVerified = cached.emailVerified,
                learningLevel = cached.learningLevel,
                dailyGoalMinutes = cached.dailyGoalMinutes,
                banglaExplanations = cached.banglaExplanations,
                accountStatus = cached.accountStatus,
                currentDay = cached.currentDay,
                streakDays = cached.streakDays
            )
        }
        val fb = authRepository.currentUser()
        val email = fb?.email.orEmpty()
        val fallbackName = fb?.displayName?.takeIf { it.isNotBlank() }
            ?: email.substringBefore("@").takeIf { it.isNotBlank() }
            ?: "Learner"
        return UserProfile(
            id = currentUserId,
            userId = currentUserId,
            email = email,
            displayName = fallbackName,
            authProvider = fb?.let { authRepository.resolveAuthProviderLabel(it) } ?: "password",
            emailVerified = fb?.isEmailVerified ?: false
        )
    }

    private fun persistProfileSnapshot(profile: UserProfile) {
        FastJsonCache.put(
            app,
            currentUserId,
            CACHE_KEY_PROFILE,
            CachedProfileSnapshot(
                userId = profile.userId.ifBlank { currentUserId },
                email = profile.email,
                displayName = profile.displayName,
                username = profile.username,
                authProvider = profile.authProvider,
                emailVerified = profile.emailVerified,
                learningLevel = profile.learningLevel,
                dailyGoalMinutes = profile.dailyGoalMinutes,
                banglaExplanations = profile.banglaExplanations,
                accountStatus = profile.accountStatus,
                currentDay = profile.currentDay,
                streakDays = profile.streakDays
            )
        )
    }

    val profileState: StateFlow<UiState<UserProfile?>> = userRepository.observeUserProfile(currentUserId)
        .onEach { profile ->
            if (profile != null) {
                persistProfileSnapshot(profile)
                if (profile.username.isNotBlank() && _actionState.value.backendUsername.isNullOrBlank()) {
                    _actionState.update { it.copy(backendUsername = profile.username) }
                }
            }
        }
        .map<UserProfile?, UiState<UserProfile?>> { profile ->
            UiState.Success(profile ?: buildImmediateProfile())
        }
        .catch { error ->
            val firestoreError = generateSequence(error) { it.cause }
                .filterIsInstance<FirebaseFirestoreException>()
                .firstOrNull()
            if (firestoreError == null && error is CancellationException) throw error
            val rootError = firestoreError ?: error
            if (Firebase.auth.currentUser?.uid == currentUserId) {
                handleFirestoreError(rootError, OperationType.GET, "users/$currentUserId")
            }
            Log.w(TAG, "Error observing user profile", rootError)
            emit(UiState.Success(buildImmediateProfile()))
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Success(buildImmediateProfile())
        )

    val sessionsState: StateFlow<UiState<List<UserSession>>> = userRepository.observeSessions(currentUserId)
        .map<List<UserSession>, UiState<List<UserSession>>> { UiState.Success(it) }
        .catch { error ->
            val firestoreError = generateSequence(error) { it.cause }
                .filterIsInstance<FirebaseFirestoreException>()
                .firstOrNull()
            if (firestoreError == null && error is CancellationException) throw error
            val rootError = firestoreError ?: error
            if (Firebase.auth.currentUser?.uid == currentUserId) {
                handleFirestoreError(rootError, OperationType.LIST, "users/$currentUserId/sessions")
            }
            Log.w(TAG, "Error observing sessions", rootError)
            emit(UiState.Error(rootError.message ?: "Failed to load active sessions"))
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Loading
        )

    init {
        hydrateCachedBackendProfile()
        syncInitialProfileAndSession()
    }

    private fun hydrateCachedBackendProfile() {
        val cachedUser = FastJsonCache.get<BackendPublicUserDto>(app, currentUserId, CACHE_KEY_BACKEND_USER)
        if (!cachedUser?.username.isNullOrBlank()) {
            _actionState.update { it.copy(backendUsername = cachedUser?.username) }
        }
        viewModelScope.launch {
            val studentApi = OfflineCoreProvider.entryPointOrNull(app)?.studentApi() ?: return@launch
            runCatching {
                BackendResponseUnwrapper.unwrapEnvelope(studentApi.getProfile()).user
            }.onSuccess { backendUser ->
                FastJsonCache.put(app, currentUserId, CACHE_KEY_BACKEND_USER, backendUser)
                if (!backendUser.username.isNullOrBlank()) {
                    _actionState.update { it.copy(backendUsername = backendUser.username) }
                }
            }
        }
    }

    fun syncBackendUser(preferredName: String? = null) {
        viewModelScope.launch {
            _actionState.update { it.copy(isSyncingBackend = true) }
            val result = authRepository.syncCurrentUserToBackend(preferredName = preferredName)
            result.onSuccess {
                _actionState.update {
                    it.copy(isSyncingBackend = false, backendSyncError = null)
                }
                hydrateCachedBackendProfile()
            }.onFailure { err ->
                _actionState.update {
                    it.copy(
                        isSyncingBackend = false,
                        backendSyncError = err.toUserFriendlyBackendMessage(
                            "Could not connect to the server to sync your account. Please check your internet connection."
                        )
                    )
                }
            }
        }
    }

    private fun syncInitialProfileAndSession() {
        viewModelScope.launch {
            val user = authRepository.currentUser() ?: return@launch
            if (user.uid != currentUserId) return@launch
            val provider = authRepository.resolveAuthProviderLabel(user)
            userRepository.ensureUserProfile(user = user, authProvider = provider)
            userRepository.upsertCurrentSession(
                userId = currentUserId,
                sessionId = currentSessionId,
                deviceName = ValidationUtils.currentDeviceName(),
                authProvider = provider
            )
        }
    }

    fun hasPasswordProvider(): Boolean {
        val user = authRepository.currentUser() ?: return false
        return user.providerData.any { it.providerId == EmailAuthProvider.PROVIDER_ID }
    }

    fun currentEmail(): String = authRepository.currentUser()?.email.orEmpty()

    fun isEmailVerified(): Boolean =
        _actionState.value.isEmailVerifiedOverride ?: (authRepository.currentUser()?.isEmailVerified ?: false)

    fun resendVerificationEmail() {
        if (_actionState.value.isVerificationBusy) return
        viewModelScope.launch {
            _actionState.update { it.copy(isVerificationBusy = true, bannerMessage = null) }
            val result = authRepository.sendEmailVerification()
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isVerificationBusy = false,
                        bannerMessage = "Verification link sent! Please check your inbox and spam folder.",
                        bannerTone = BannerTone.SUCCESS
                    )
                }
            }.onFailure { err ->
                _actionState.update {
                    it.copy(
                        isVerificationBusy = false,
                        bannerMessage = err.message ?: "Failed to resend verification email.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun checkEmailVerificationStatus(onVerified: () -> Unit = {}) {
        if (_actionState.value.isVerificationBusy) return
        viewModelScope.launch {
            _actionState.update { it.copy(isVerificationBusy = true, bannerMessage = null) }
            val result = authRepository.reloadCurrentUser()
            result.onSuccess { user ->
                if (user.isEmailVerified) {
                    AuthPreferences.setVerificationDeferred(app, user.uid, false)
                    val provider = authRepository.resolveAuthProviderLabel(user)
                    launch { authRepository.syncCurrentUserToBackend() }
                    launch {
                        withTimeoutOrNull(3000L) {
                            userRepository.syncEmailVerified(user.uid, true, provider)
                        }
                    }
                    _actionState.update {
                        it.copy(
                            isVerificationBusy = false,
                            isEmailVerifiedOverride = true,
                            bannerMessage = "Email verified! Your account is fully secured.",
                            bannerTone = BannerTone.SUCCESS
                        )
                    }
                    onVerified()
                } else {
                    _actionState.update {
                        it.copy(
                            isVerificationBusy = false,
                            bannerMessage = "Email not verified yet. Open the link in your inbox, then tap I Verified again.",
                            bannerTone = BannerTone.WARNING
                        )
                    }
                }
            }.onFailure { err ->
                _actionState.update {
                    it.copy(
                        isVerificationBusy = false,
                        bannerMessage = err.message ?: "Could not check verification status.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun clearBackendSyncError() {
        _actionState.update { it.copy(backendSyncError = null) }
    }

    fun clearBanner() {
        _actionState.update { it.copy(bannerMessage = null) }
    }

    fun showError(message: String) {
        _actionState.update {
            it.copy(
                isBusy = false,
                bannerMessage = message,
                bannerTone = BannerTone.ERROR
            )
        }
    }

    fun hydrateAvatar(context: Context, remotePhotoUrl: String? = null) {
        if (!remotePhotoUrl.isNullOrBlank() && remotePhotoUrl != "null") {
            StudentAvatarRepository.cacheRemoteAvatarUrlIfPresent(context, currentUserId, remotePhotoUrl)
        }
        val resolved = StudentAvatarRepository.resolveBestAvatarUrl(context, currentUserId, remotePhotoUrl)
        if (!resolved.isNullOrBlank() && _actionState.value.avatarUrl != resolved) {
            _actionState.update { it.copy(avatarUrl = resolved) }
        }
    }

    fun uploadAvatar(
        context: Context,
        sourceUri: Uri,
        onFinished: (Boolean) -> Unit = {}
    ) {
        viewModelScope.launch {
            _actionState.update { it.copy(isUploadingAvatar = true, bannerMessage = null) }
            val result = StudentAvatarRepository.uploadAvatar(context, currentUserId, sourceUri)
            result.onSuccess { outcome ->
                _actionState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        avatarUrl = outcome.avatarUrl,
                        bannerMessage = outcome.message,
                        bannerTone = if (outcome.syncedToCloud) BannerTone.SUCCESS else BannerTone.INFO
                    )
                }
                onFinished(outcome.syncedToCloud)
            }.onFailure { err ->
                _actionState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        bannerMessage = err.message ?: "Could not process the selected photo.",
                        bannerTone = BannerTone.ERROR
                    )
                }
                onFinished(false)
            }
        }
    }

    fun removeAvatar(
        context: Context,
        onFinished: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _actionState.update { it.copy(isUploadingAvatar = true, bannerMessage = null) }
            val result = StudentAvatarRepository.removeAvatar(context, currentUserId)
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        avatarUrl = null,
                        bannerMessage = "Profile photo removed.",
                        bannerTone = BannerTone.INFO
                    )
                }
                onFinished()
            }.onFailure { err ->
                _actionState.update {
                    it.copy(
                        isUploadingAvatar = false,
                        bannerMessage = err.message ?: "Could not remove profile photo.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun updateProfile(
        displayName: String,
        learningLevel: LearningLevel,
        dailyGoalMinutes: Int,
        banglaExplanations: Boolean,
        usernameInput: String? = null
    ) {
        val trimmedName = displayName.trim()
        if (!ValidationUtils.isValidDisplayName(trimmedName)) {
            _actionState.update {
                it.copy(
                    bannerMessage = "Name must be between 2 and 60 characters.",
                    bannerTone = BannerTone.ERROR
                )
            }
            return
        }

        val cleanUsername = usernameInput?.trim()?.removePrefix("@")?.lowercase()?.takeIf { it.isNotBlank() }
        if (cleanUsername != null) {
            if (cleanUsername.length !in 3..24 ||
                !Regex("^[a-z0-9][a-z0-9_]*$").matches(cleanUsername) ||
                cleanUsername.contains("__") ||
                cleanUsername.endsWith("_")
            ) {
                _actionState.update {
                    it.copy(
                        bannerMessage = "Username must be 3–24 characters using lowercase letters, numbers, or single underscores.",
                        bannerTone = BannerTone.ERROR
                    )
                }
                return
            }
        }

        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }

            val studentApi = OfflineCoreProvider.entryPointOrNull(app)?.studentApi()
            var finalUsername = cleanUsername
            if (studentApi != null) {
                val backendRes = runCatching {
                    BackendResponseUnwrapper.unwrapEnvelope(
                        studentApi.patchProfile(
                            UpdateStudentProfileRequestDto(
                                name = trimmedName,
                                username = cleanUsername
                            )
                        )
                    ).user
                }
                backendRes.onFailure { err ->
                    _actionState.update {
                        it.copy(
                            isBusy = false,
                            bannerMessage = err.toUserFriendlyBackendMessage("Could not update profile on server."),
                            bannerTone = BannerTone.ERROR
                        )
                    }
                    return@launch
                }.onSuccess { updatedUser ->
                    FastJsonCache.put(app, currentUserId, CACHE_KEY_BACKEND_USER, updatedUser)
                    FastJsonCache.remove(app, currentUserId, "community_feed_p1")
                    FastJsonCache.remove(app, currentUserId, "community_leaderboard")
                    if (!updatedUser.username.isNullOrBlank()) {
                        finalUsername = updatedUser.username
                        _actionState.update { it.copy(backendUsername = updatedUser.username) }
                    }
                }
            }

            val result = userRepository.updateProfilePreferences(
                userId = currentUserId,
                displayName = trimmedName,
                learningLevel = learningLevel,
                dailyGoalMinutes = dailyGoalMinutes,
                banglaExplanations = banglaExplanations,
                username = finalUsername
            )
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = "Profile & @username saved.",
                        bannerTone = BannerTone.SUCCESS
                    )
                }
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Failed to update profile.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun changePassword(currentPassword: String, newPassword: String, confirmPassword: String) {
        if (currentPassword.isBlank()) {
            _actionState.update {
                it.copy(bannerMessage = "Enter your current password.", bannerTone = BannerTone.ERROR)
            }
            return
        }
        if (!ValidationUtils.evaluatePassword(newPassword).isStrongEnough) {
            _actionState.update {
                it.copy(
                    bannerMessage = "New password must be at least 8 characters with uppercase, lowercase, and a number.",
                    bannerTone = BannerTone.ERROR
                )
            }
            return
        }
        if (newPassword != confirmPassword) {
            _actionState.update {
                it.copy(bannerMessage = "New passwords do not match.", bannerTone = BannerTone.ERROR)
            }
            return
        }

        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val result = authRepository.updatePasswordWithReauth(currentPassword, newPassword)
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = "Password updated securely.",
                        bannerTone = BannerTone.SUCCESS
                    )
                }
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Could not update password.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun sendPasswordResetEmailToSelf() {
        val email = currentEmail()
        if (email.isBlank()) return
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val result = authRepository.sendPasswordResetEmail(email)
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = "Password recovery email sent to $email.",
                        bannerTone = BannerTone.SUCCESS
                    )
                }
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Failed to send password reset email.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun revokeSession(sessionId: String) {
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val result = userRepository.revokeSession(currentUserId, sessionId)
            result.onSuccess {
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = "Device session removed.",
                        bannerTone = BannerTone.INFO
                    )
                }
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Failed to remove session.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun reactivateAccount() {
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val statusResult = userRepository.updateAccountStatus(currentUserId, AccountStatus.ACTIVE)
            statusResult.onSuccess {
                val user = authRepository.currentUser()
                val provider = user?.let { authRepository.resolveAuthProviderLabel(it) } ?: "password"
                userRepository.upsertCurrentSession(
                    userId = currentUserId,
                    sessionId = currentSessionId,
                    deviceName = ValidationUtils.currentDeviceName(),
                    authProvider = provider
                )
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = "Welcome back! Your account is active again.",
                        bannerTone = BannerTone.SUCCESS
                    )
                }
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Could not reactivate account.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        }
    }

    fun deactivateAccount(credentialManager: CredentialManager) {
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            try {
                val result = userRepository.updateAccountStatus(currentUserId, AccountStatus.DEACTIVATED)
                result.onSuccess {
                    withTimeoutOrNull(800L) {
                        runCatching { userRepository.markSessionInactive(currentUserId, currentSessionId) }
                    }
                    authRepository.signOut(credentialManager)
                }.onFailure { error ->
                    _actionState.update {
                        it.copy(
                            isBusy = false,
                            bannerMessage = error.message ?: "Failed to deactivate account.",
                            bannerTone = BannerTone.ERROR
                        )
                    }
                }
            } finally {
                _actionState.update { it.copy(isBusy = false) }
            }
        }
    }

    fun deleteAccountWithPassword(password: String, credentialManager: CredentialManager) {
        if (password.isBlank()) {
            _actionState.update {
                it.copy(bannerMessage = "Enter your password to confirm deletion.", bannerTone = BannerTone.ERROR)
            }
            return
        }
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val reauth = authRepository.reauthenticateWithPassword(password)
            reauth.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Password verification failed.",
                        bannerTone = BannerTone.ERROR
                    )
                }
                return@launch
            }
            performAccountDeletion(credentialManager)
        }
    }

    fun deleteAccountWithGoogleToken(idToken: String, credentialManager: CredentialManager) {
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true, bannerMessage = null) }
            val reauth = authRepository.reauthenticateWithGoogleIdToken(idToken)
            reauth.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Google re-authentication failed.",
                        bannerTone = BannerTone.ERROR
                    )
                }
                return@launch
            }
            performAccountDeletion(credentialManager)
        }
    }

    private suspend fun performAccountDeletion(credentialManager: CredentialManager) {
        try {
            val dataResult = userRepository.deleteAllUserData(currentUserId)
            dataResult.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Could not delete cloud data.",
                        bannerTone = BannerTone.ERROR
                    )
                }
                return
            }
            val authResult = authRepository.deleteCurrentAuthUser()
            authResult.onSuccess {
                authRepository.signOut(credentialManager)
            }.onFailure { error ->
                _actionState.update {
                    it.copy(
                        isBusy = false,
                        bannerMessage = error.message ?: "Could not delete authentication account.",
                        bannerTone = BannerTone.ERROR
                    )
                }
            }
        } finally {
            _actionState.update { it.copy(isBusy = false) }
        }
    }

    fun signOut(credentialManager: CredentialManager) {
        viewModelScope.launch {
            _actionState.update { it.copy(isBusy = true) }
            try {
                withTimeoutOrNull(800L) {
                    try {
                        userRepository.markSessionInactive(currentUserId, currentSessionId)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                    }
                }
                authRepository.signOut(credentialManager)
            } finally {
                _actionState.update { DashboardActionState() }
            }
        }
    }

    private companion object {
        const val TAG = "DashboardVM"
        const val STOP_TIMEOUT_MILLIS = 5000L
        const val CACHE_KEY_PROFILE = "dashboard_user_profile"
        const val CACHE_KEY_BACKEND_USER = "dashboard_backend_user"
    }
}
