package com.example.core.wordofday

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

object WordOfTheDayNotificationConstants {
    const val CHANNEL_ID = "word_of_the_day"
    const val NOTIFICATION_ID = 4308
    const val REQ_CODE = 4308
    const val EXTRA_OPEN_WORD_OF_THE_DAY = "extra_open_word_of_the_day"
    const val EXTRA_WORD_JSON = "extra_word_of_the_day_json"
    const val EXTRA_SLOT = "extra_word_of_the_day_slot"
}

class WordOfTheDayReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val appContext = context.applicationContext
        val slot = WordOfTheDaySlot.fromId(intent?.getStringExtra(WordOfTheDayNotificationConstants.EXTRA_SLOT))
        val pendingResult = goAsync()
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            try {
                WordOfTheDayScheduler.postMorningNotificationIfEligible(appContext, slot = slot)
                WordOfTheDayScheduler.scheduleMorningNotification(appContext)
            } finally {
                pendingResult.finish()
            }
        }
    }
}

class WordOfTheDayBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            WordOfTheDayScheduler.scheduleMorningNotification(context)
        }
    }
}

object WordOfTheDayScheduler {
    fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        val channel = NotificationChannel(
            WordOfTheDayNotificationConstants.CHANNEL_ID,
            context.getString(R.string.word_of_the_day_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = context.getString(R.string.word_of_the_day_channel_desc)
        }
        manager.createNotificationChannel(channel)
    }

    /**
     * Schedules all 3 daily Word of the Day notifications (Morning, Lunch, Evening).
     * Uses backend-synced times stored in WordOfTheDayStorage when available.
     */
    fun scheduleMorningNotification(context: Context) {
        val appContext = context.applicationContext
        val config = WordOfTheDayStorage.getScheduleConfig(appContext)
        ensureNotificationChannel(appContext)
        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return

        for (slot in WordOfTheDaySlot.entries) {
            val intent = Intent(appContext, WordOfTheDayReceiver::class.java).apply {
                putExtra(WordOfTheDayNotificationConstants.EXTRA_SLOT, slot.id)
            }
            val pi = PendingIntent.getBroadcast(
                appContext,
                slot.requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            if (!config.enabled) {
                alarmManager.cancel(pi)
                continue
            }
            val (hour, minute) = config.timeForSlot(slot)
            val triggerAtMillis = WordOfTheDayRules.nextMorningTriggerMillis(
                nowMillis = System.currentTimeMillis(),
                hour = hour,
                minute = minute
            )
            alarmManager.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                triggerAtMillis,
                AlarmManager.INTERVAL_DAY,
                pi
            )
        }
    }

    suspend fun postMorningNotificationIfEligible(
        context: Context,
        force: Boolean = false,
        slot: WordOfTheDaySlot = WordOfTheDaySlot.MORNING
    ): Boolean {
        val appContext = context.applicationContext
        val config = WordOfTheDayStorage.getScheduleConfig(appContext)
        if (!force && !config.enabled) {
            return false
        }
        val todayKey = WordOfTheDayStorage.todayDateKey()
        if (!force && !WordOfTheDayRules.shouldNotifyForSlot(
                WordOfTheDayStorage.getLastNotifiedSlotKey(appContext, slot),
                todayKey,
                slot
            )
        ) {
            return false
        }
        val entry = WordOfTheDaySync.resolveEntryForNotification(appContext, todayKey) ?: return false
        return postNotificationForEntry(
            context = appContext,
            entry = entry,
            slot = slot,
            dateKey = todayKey
        )
    }

    fun postNotificationForEntry(
        context: Context,
        entry: WordOfTheDayEntry,
        slot: WordOfTheDaySlot = WordOfTheDaySlot.MORNING,
        dateKey: String = WordOfTheDayStorage.todayDateKey()
    ): Boolean {
        val appContext = context.applicationContext
        if (!DailySessionReminderPrefs.hasNotificationPermission(appContext)) {
            return false
        }
        ensureNotificationChannel(appContext)

        val launchIntent = Intent(appContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(WordOfTheDayNotificationConstants.EXTRA_OPEN_WORD_OF_THE_DAY, true)
            putExtra(WordOfTheDayNotificationConstants.EXTRA_WORD_JSON, entry.toJson().toString())
        }
        val contentPi = PendingIntent.getActivity(
            appContext,
            slot.requestCode,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = WordOfTheDayRules.formatNotificationTitleForSlot(entry, slot)
        val summary = WordOfTheDayRules.formatNotificationSummary(entry)
        val bigText = WordOfTheDayRules.formatNotificationBigText(entry)

        val notification = NotificationCompat.Builder(
            appContext,
            WordOfTheDayNotificationConstants.CHANNEL_ID
        )
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(summary)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .bigText(bigText)
            )
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentPi)
            .setAutoCancel(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(appContext, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }

        return try {
            NotificationManagerCompat.from(appContext)
                .notify(slot.requestCode, notification)
            WordOfTheDayStorage.markWordShown(appContext, entry)
            WordOfTheDayStorage.markNotifiedForSlot(appContext, slot, dateKey)
            true
        } catch (_: SecurityException) {
            false
        }
    }
}
