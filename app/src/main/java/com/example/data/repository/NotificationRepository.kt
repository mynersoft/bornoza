package com.example.data.repository

import android.content.Context
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.NotificationApi
import com.example.core.network.api.NotificationDeleteResponseDto
import com.example.core.network.api.NotificationReadAllResponseDto
import com.example.core.network.api.NotificationSingleResponseDto
import com.example.core.network.api.NotificationsListResponseDto
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.data.local.FastJsonCache
import com.example.data.local.OfflineCoreProvider
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException

class NotificationRepository(context: Context) {
    private val appContext = context.applicationContext

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    private fun notificationApi(): NotificationApi =
        OfflineCoreProvider.entryPointOrNull(appContext)?.notificationApi()
            ?: throw IllegalStateException("Notification API is not initialized.")

    fun getCachedNotifications(): NotificationsListResponseDto? =
        FastJsonCache.get(appContext, currentUid(), CACHE_NOTIFICATIONS, maxAgeMs = 15 * 60_000L)

    fun cacheNotifications(data: NotificationsListResponseDto) {
        FastJsonCache.put(appContext, currentUid(), CACHE_NOTIFICATIONS, data)
    }

    suspend fun fetchNotifications(limit: Int = 30): Result<NotificationsListResponseDto> =
        safeApiCall("Could not load notifications.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(notificationApi().getNotifications(limit))
            FastJsonCache.put(appContext, currentUid(), CACHE_NOTIFICATIONS, data)
            data
        }

    suspend fun markAllRead(): Result<NotificationReadAllResponseDto> =
        safeApiCall("Could not mark notifications read.") {
            BackendResponseUnwrapper.unwrapEnvelope(notificationApi().markAllRead())
        }

    suspend fun markRead(notificationId: String): Result<NotificationSingleResponseDto> =
        safeApiCall("Could not update notification.") {
            BackendResponseUnwrapper.unwrapEnvelope(notificationApi().markRead(notificationId))
        }

    suspend fun deleteNotification(notificationId: String): Result<NotificationDeleteResponseDto> =
        safeApiCall("Could not delete notification.") {
            BackendResponseUnwrapper.unwrapEnvelope(notificationApi().deleteNotification(notificationId))
        }

    private suspend inline fun <T> safeApiCall(
        fallbackError: String,
        crossinline block: suspend () -> T
    ): Result<T> {
        return try {
            Result.success(block())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(Exception(e.toUserFriendlyBackendMessage(fallbackError), e))
        }
    }

    private companion object {
        const val CACHE_NOTIFICATIONS = "student_notifications"
    }
}
