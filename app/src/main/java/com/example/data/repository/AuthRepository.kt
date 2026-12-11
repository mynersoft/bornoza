package com.example.data.repository

import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import com.example.core.network.BackendUrlConfig
import com.example.core.network.NetworkClient
import com.example.core.network.toUserFriendlyBackendMessage
import com.google.firebase.Firebase
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthEmailException
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException

class AuthRepository(
    private val auth: FirebaseAuth = Firebase.auth
) {
    fun currentUser(): FirebaseUser? = auth.currentUser

    fun authStateFlow(): Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        trySend(auth.currentUser)
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun signInWithEmail(email: String, password: String): Result<FirebaseUser> {
        return try {
            val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
            val user = result.user ?: return Result.failure(IllegalStateException("Sign-in succeeded without user record."))
            user.reload().await()
            Result.success(auth.currentUser ?: user)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Email sign-in failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun registerWithEmail(
        displayName: String,
        email: String,
        password: String,
        onUserCreated: (FirebaseUser) -> Unit = {}
    ): Result<RegistrationOutcome> {
        return try {
            val result = auth.createUserWithEmailAndPassword(email.trim(), password).await()
            val user = result.user ?: return Result.failure(IllegalStateException("Registration failed to create user."))
            onUserCreated(user)
            val profileUpdates = UserProfileChangeRequest.Builder()
                .setDisplayName(displayName.trim())
                .build()
            runCatching { user.updateProfile(profileUpdates).await() }
                .onFailure { Log.w(TAG, "Profile name update after registration failed: ${it.message}") }
            val verifyAttempt = runCatching { user.sendEmailVerification().await() }
            if (verifyAttempt.isFailure) {
                Log.w(TAG, "Verification email send after registration failed: ${verifyAttempt.exceptionOrNull()?.message}")
            }
            Result.success(
                RegistrationOutcome(
                    user = user,
                    verificationEmailSent = verifyAttempt.isSuccess,
                    verificationWarning = verifyAttempt.exceptionOrNull()?.let { mapAuthError(it as? Exception ?: Exception(it)) }
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Email registration failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun sendEmailVerification(): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            user.sendEmailVerification().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Send email verification failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun reloadCurrentUser(): Result<FirebaseUser> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            user.reload().await()
            val refreshed = auth.currentUser ?: user
            Result.success(refreshed)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Reload user failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun sendPasswordResetEmail(email: String): Result<Unit> {
        return try {
            auth.sendPasswordResetEmail(email.trim()).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Password reset failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun updatePasswordWithReauth(
        currentPassword: String,
        newPassword: String
    ): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            val email = user.email ?: return Result.failure(IllegalStateException("No email linked to this account."))
            val credential = EmailAuthProvider.getCredential(email, currentPassword)
            user.reauthenticate(credential).await()
            user.updatePassword(newPassword).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Password update failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun signInWithGoogleIdToken(idToken: String): Result<FirebaseUser> {
        return try {
            val credential = GoogleAuthProvider.getCredential(idToken, null)
            val result = auth.signInWithCredential(credential).await()
            val user = result.user ?: return Result.failure(IllegalStateException("Google Sign-In returned no user."))
            Result.success(user)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Google Firebase credential sign-in failed: ${e.message}")
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun reauthenticateWithPassword(password: String): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            val email = user.email ?: return Result.failure(IllegalStateException("Account has no email."))
            user.reauthenticate(EmailAuthProvider.getCredential(email, password)).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun reauthenticateWithGoogleIdToken(idToken: String): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            user.reauthenticate(GoogleAuthProvider.getCredential(idToken, null)).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun deleteCurrentAuthUser(): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(IllegalStateException("No signed-in user."))
            user.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(toAuthFailure(e))
        }
    }

    suspend fun signOut(credentialManager: CredentialManager) {
        withContext(NonCancellable) {
            try {
                auth.signOut()
            } finally {
                withTimeoutOrNull(1200L) {
                    try {
                        credentialManager.clearCredentialState(ClearCredentialStateRequest())
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Throwable) {
                        Log.w(TAG, "Failed to clear credential state: ${e.message}")
                    }
                }
            }
        }
    }

    fun resolveAuthProviderLabel(user: FirebaseUser): String {
        val providers = user.providerData.map { it.providerId }.filter { it != "firebase" }
        val hasGoogle = providers.contains(GoogleAuthProvider.PROVIDER_ID)
        val hasPassword = providers.contains(EmailAuthProvider.PROVIDER_ID)
        return when {
            hasGoogle && hasPassword -> "multi"
            hasGoogle -> "google"
            else -> "password"
        }
    }

    fun requiresEmailVerification(user: FirebaseUser): Boolean {
        val providers = user.providerData.map { it.providerId }.filter { it != "firebase" }
        val usesPassword = providers.contains(EmailAuthProvider.PROVIDER_ID)
        val usesGoogle = providers.contains(GoogleAuthProvider.PROVIDER_ID)
        return usesPassword && !usesGoogle && !user.isEmailVerified
    }

    /**
     * Syncs the current Firebase user into the backend MongoDB `users`
     * and `usersettings` collections so backend features & admin roles work seamlessly.
     */
    suspend fun syncCurrentUserToBackend(
        preferredName: String? = null,
        isRegistration: Boolean = false
    ): Result<Unit> {
        val baseUrl = BackendUrlConfig.baseUrl()
        if (baseUrl.isBlank()) {
            return Result.failure(IllegalStateException("BACKEND_BASE_URL is not configured."))
        }
        val user = auth.currentUser
            ?: return Result.failure(IllegalStateException("No signed-in Firebase user."))
        return try {
            val token = user.getIdToken(false).await().token
                ?: return Result.failure(IllegalStateException("Firebase ID token is empty."))
            val safeName = (preferredName ?: user.displayName ?: user.email?.substringBefore("@") ?: "Learner")
                .trim()
                .let { if (it.length < 2) "Learner" else it.take(60) }
            val primaryPath = if (isRegistration) "/api/v1/auth/email/register" else "/api/v1/auth/sync"
            val payload = JSONObject().put("name", safeName).toString()

            withContext(Dispatchers.IO) {
                var response = executeAuthSyncCall(baseUrl, primaryPath, user, token, payload)
                if (!response.isSuccess && isRegistration && (response.code == 400 || response.code == 404)) {
                    val unifiedRes = executeAuthSyncCall(baseUrl, "/api/v1/auth/sync", user, token, payload)
                    if (unifiedRes.isSuccess) {
                        response = unifiedRes
                    }
                }
                if (response.isSuccess) {
                    Result.success(Unit)
                } else {
                    val detail = if (response.code >= 500 &&
                        (response.message.contains("Something went wrong", ignoreCase = true) ||
                            response.message.contains("<html", ignoreCase = true))
                    ) {
                        probeHealthError(baseUrl) ?: "${response.message}. Check Vercel MONGODB_URI / FIREBASE_* env vars and MongoDB Atlas IP Access (0.0.0.0/0)."
                    } else {
                        response.message
                    }
                    val logMsg = "Backend user sync failed (HTTP ${response.code}): $detail"
                    Log.w(TAG, logMsg)
                    val userMsg = if (response.code >= 500) {
                        "Unable to sync with the server right now. Some features may update once connection is restored."
                    } else {
                        BackendApiException(response.message, null, response.code).toUserFriendlyBackendMessage(
                            "Could not sync your account right now. Please try again."
                        )
                    }
                    Result.failure(IOException(userMsg))
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Backend user sync skipped: ${e.message}")
            Result.failure(IOException(e.toUserFriendlyBackendMessage("Could not sync your account right now. Please try again.")))
        }
    }

    private data class SyncResponse(val isSuccess: Boolean, val code: Int, val message: String)

    private fun probeHealthError(baseUrl: String): String? {
        return runCatching {
            val req = Request.Builder().url("$baseUrl/api/v1/health").get().build()
            NetworkClient.standard.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val json = JSONObject(raw)
                if (!json.has("firebaseAdmin") && !json.has("mongodb")) return@use null
                val fb = json.optString("firebaseAdmin", "unknown")
                val db = json.optString("mongodb", "unknown")
                "firebaseAdmin=$fb, mongodb=$db"
            }
        }.getOrNull()
    }

    private suspend fun executeAuthSyncCall(
        baseUrl: String,
        path: String,
        user: FirebaseUser,
        initialToken: String,
        payload: String
    ): SyncResponse {
        var token = initialToken
        var refreshedToken = false
        var attempt = 0
        val maxAttempts = 2
        val transientCodes = setOf(408, 502, 503, 504)

        while (true) {
            attempt += 1
            val request = Request.Builder()
                .url("$baseUrl$path")
                .header("Authorization", "Bearer $token")
                .header("Accept", "application/json")
                .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            try {
                NetworkClient.standard.newCall(request).execute().use { res ->
                    val raw = res.body?.string().orEmpty()

                    if (res.code == 401 && !refreshedToken) {
                        refreshedToken = true
                        val fresh = runCatching { user.getIdToken(true).await().token }.getOrNull()
                        if (!fresh.isNullOrBlank()) {
                            token = fresh
                            attempt -= 1
                            return@use
                        }
                    }

                    if (res.code in transientCodes && attempt < maxAttempts) {
                        kotlinx.coroutines.delay(350L)
                        return@use
                    }

                    val cleanedRaw = if (raw.trimStart().startsWith("<")) "Server error (${res.code})" else raw.take(160)
                    val errMsg = runCatching {
                        val j = JSONObject(raw)
                        j.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                            ?: j.optString("error").takeIf { it.isNotBlank() }
                            ?: cleanedRaw
                    }.getOrDefault(cleanedRaw).ifBlank { res.message }
                    return SyncResponse(res.isSuccessful, res.code, errMsg)
                }
            } catch (e: IOException) {
                val isTransient = e is java.io.EOFException ||
                    e is java.net.SocketTimeoutException ||
                    e.message.orEmpty().contains("reset", ignoreCase = true)
                if (isTransient && attempt < maxAttempts) {
                    kotlinx.coroutines.delay(350L)
                    continue
                }
                throw e
            }
        }
    }

    private fun mapAuthError(e: Exception): String {
        val rawMsg = e.message.orEmpty()
        if (rawMsg.contains("operation is not allowed", ignoreCase = true) ||
            rawMsg.contains("sign-in provider is disabled", ignoreCase = true)
        ) {
            return EMAIL_PROVIDER_DISABLED_MSG
        }
        return when (e) {
            is FirebaseAuthWeakPasswordException ->
                "Password is too weak. Use at least 8 characters with uppercase, lowercase, and a number."
            is FirebaseAuthInvalidCredentialsException ->
                "Invalid email or password. Please check your details and try again."
            is FirebaseAuthInvalidUserException ->
                "No active account matches this email. Please check the address or create a new account."
            is FirebaseAuthUserCollisionException ->
                "An account already exists with this email. Try signing in or using Continue with Google."
            is FirebaseAuthRecentLoginRequiredException ->
                "For your security, please re-authenticate before completing this sensitive change."
            is FirebaseAuthEmailException ->
                "We could not deliver the verification or recovery email right now. Please try again shortly."
            is FirebaseNetworkException ->
                "No internet connection. Please check your network and try again."
            is FirebaseAuthException -> {
                when (e.errorCode) {
                    "ERROR_OPERATION_NOT_ALLOWED" -> EMAIL_PROVIDER_DISABLED_MSG
                    "ERROR_TOO_MANY_REQUESTS" ->
                        "Too many requests in a short time. Please wait a minute before trying again."
                    "ERROR_USER_DISABLED" ->
                        "This account has been disabled. Contact support for assistance."
                    "ERROR_APP_NOT_AUTHORIZED",
                    "ERROR_INVALID_API_KEY" ->
                        "This build is not authorized in Firebase Console. Verify the app package and SHA-1 certificate."
                    else -> {
                        if (rawMsg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true) ||
                            rawMsg.contains("operation is not allowed", ignoreCase = true)
                        ) {
                            EMAIL_PROVIDER_DISABLED_MSG
                        } else {
                            e.localizedMessage ?: "Authentication failed. Please try again."
                        }
                    }
                }
            }
            else -> {
                if (rawMsg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true)) {
                    EMAIL_PROVIDER_DISABLED_MSG
                } else {
                    e.localizedMessage ?: "Authentication failed. Please try again."
                }
            }
        }
    }

    private fun isProviderDisabledException(e: Exception): Boolean {
        if (e is FirebaseAuthException && e.errorCode == "ERROR_OPERATION_NOT_ALLOWED") return true
        val msg = e.message.orEmpty()
        return msg.contains("operation is not allowed", ignoreCase = true) ||
            msg.contains("sign-in provider is disabled", ignoreCase = true) ||
            msg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true)
    }

    private fun toAuthFailure(e: Exception): AuthFailureException {
        return AuthFailureException(
            message = mapAuthError(e),
            cause = e,
            isProviderDisabled = isProviderDisabledException(e)
        )
    }

    private companion object {
        const val TAG = "AuthRepository"
        const val EMAIL_PROVIDER_DISABLED_MSG =
            "Email/Password authentication is currently disabled in Firebase Console for this project. Enable it under Authentication > Sign-in method, or sign in with Google below."
    }
}

data class RegistrationOutcome(
    val user: FirebaseUser,
    val verificationEmailSent: Boolean,
    val verificationWarning: String? = null
)

class AuthFailureException(
    override val message: String,
    cause: Throwable? = null,
    val isProviderDisabled: Boolean = false
) : Exception(message, cause)
