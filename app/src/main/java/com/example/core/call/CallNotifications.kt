package com.example.core.call

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R
import com.example.core.reminder.DailySessionReminderPrefs
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

sealed interface CallPushEvent {
    data class CallEnded(val roomId: String, val reason: String) : CallPushEvent
}

object CallPushEventBus {
    private val _events = MutableSharedFlow<CallPushEvent>(extraBufferCapacity = 16)
    val events: SharedFlow<CallPushEvent> = _events.asSharedFlow()

    fun emit(event: CallPushEvent) {
        _events.tryEmit(event)
    }
}

object CallNotificationConstants {
    const val CHANNEL_ID = "call_invites"
    const val EXTRA_OPEN_CALL_ROOM_ID = "extra_open_call_room_id"
    const val EXTRA_OPEN_CALL_CALLER_NAME = "extra_open_call_caller_name"

    fun notificationIdForCall(roomId: String): Int {
        return 9000 + ((roomId.hashCode() and 0x7fffffff) % 10_000)
    }
}

object ActiveCallTracker {
    @Volatile
    var activeCallRoomId: String? = null
        private set

    fun setActiveCall(roomId: String?) {
        activeCallRoomId = roomId
    }
}

object CallInviteNotifier {
    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val appContext = context.applicationContext
        val manager = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        if (manager.getNotificationChannel(CallNotificationConstants.CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CallNotificationConstants.CHANNEL_ID,
            appContext.getString(R.string.call_invites_channel_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = appContext.getString(R.string.call_invites_channel_desc)
            enableVibration(true)
            enableLights(true)
            setShowBadge(true)
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }
        manager.createNotificationChannel(channel)
    }

    fun showIncomingCallInvite(
        context: Context,
        callRoomId: String,
        callerName: String,
        title: String,
        isRandom: Boolean = false
    ): Boolean {
        val appContext = context.applicationContext
        if (callRoomId.isBlank()) return false
        if (ActiveCallTracker.activeCallRoomId == callRoomId) return false
        if (!DailySessionReminderPrefs.hasNotificationPermission(appContext)) return false

        ensureChannel(appContext)
        val notificationId = CallNotificationConstants.notificationIdForCall(callRoomId)
        val launchIntent = Intent(appContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(CallNotificationConstants.EXTRA_OPEN_CALL_ROOM_ID, callRoomId)
            putExtra(CallNotificationConstants.EXTRA_OPEN_CALL_CALLER_NAME, callerName)
        }
        val contentIntent = PendingIntent.getActivity(
            appContext,
            notificationId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val safeCaller = callerName.ifBlank { "Classmate" }
        val effectiveRandom = isRandom || title.contains("Random", ignoreCase = true)
        val notificationTitle = if (effectiveRandom) "Incoming Random Call" else "Incoming Video Call"
        val defaultInviteText = if (effectiveRandom) "Random 1-on-1 English Practice" else "1-on-1 English Call"
        val built = NotificationCompat.Builder(appContext, CallNotificationConstants.CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(notificationTitle)
            .setContentText("$safeCaller is inviting you: ${title.ifBlank { defaultInviteText }}")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(appContext, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }

        return try {
            NotificationManagerCompat.from(appContext).notify(notificationId, built)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun clearCallNotification(context: Context, callRoomId: String) {
        if (callRoomId.isBlank()) return
        NotificationManagerCompat.from(context.applicationContext)
            .cancel(CallNotificationConstants.notificationIdForCall(callRoomId))
    }
}
