package com.example.core.chat

import android.content.Context
import com.example.data.repository.ChatRepository
import com.example.domain.model.ChatIncomingNotification
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class ChatMessagingService : FirebaseMessagingService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        saveCachedFcmToken(applicationContext, token)
        val hasSignedInUser = com.google.firebase.FirebaseApp.getApps(applicationContext).isNotEmpty() &&
            runCatching { Firebase.auth.currentUser != null }.getOrDefault(false)
        if (hasSignedInUser) {
            serviceScope.launch {
                runCatching { ChatRepository().registerPushToken(token) }
            }
        }
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val data = remoteMessage.data
        when (data["type"]) {
            "call_invite" -> {
                val callRoomId = data["callRoomId"].orEmpty()
                if (callRoomId.isBlank()) return
                val callMode = data["callMode"].orEmpty()
                com.example.core.call.CallInviteNotifier.showIncomingCallInvite(
                    context = applicationContext,
                    callRoomId = callRoomId,
                    callerName = data["callerName"].orEmpty().ifBlank { "Classmate" },
                    title = data["title"].orEmpty().ifBlank {
                        if (callMode.equals("random", ignoreCase = true)) {
                            "Random 1-on-1 English Call"
                        } else {
                            "1-on-1 English Video Call"
                        }
                    },
                    isRandom = callMode.equals("random", ignoreCase = true)
                )
            }

            "call_ended" -> {
                val callRoomId = data["callRoomId"].orEmpty()
                if (callRoomId.isBlank()) return
                com.example.core.call.CallInviteNotifier.clearCallNotification(applicationContext, callRoomId)
                com.example.core.call.CallPushEventBus.emit(
                    com.example.core.call.CallPushEvent.CallEnded(
                        roomId = callRoomId,
                        reason = data["reason"].orEmpty()
                    )
                )
            }

            "chat_message" -> {
                val roomId = data["roomId"].orEmpty()
                val messageId = data["messageId"].orEmpty()
                if (roomId.isBlank() || messageId.isBlank()) return

                val notification = ChatIncomingNotification(
                    messageId = messageId,
                    roomId = roomId,
                    roomName = data["roomName"].orEmpty().ifBlank { "Study Room" },
                    roomType = data["roomType"].orEmpty().ifBlank { "group" },
                    roomEmoji = data["roomEmoji"].orEmpty().ifBlank { "🦁" },
                    senderId = data["senderId"].orEmpty(),
                    senderName = data["senderName"].orEmpty().ifBlank { "Learner" },
                    senderBadge = data["senderBadge"].orEmpty(),
                    textPreview = data["textPreview"].orEmpty().ifBlank { "New message" },
                    createdAt = data["createdAt"].orEmpty()
                )
                ChatMessageNotifier.showIncomingMessage(applicationContext, notification)
            }

            "word_of_the_day" -> {
                val word = data["word"].orEmpty().trim()
                val meaning = data["meaning"].orEmpty().trim()
                if (word.isBlank() || meaning.isBlank()) return
                val entry = com.example.core.wordofday.WordOfTheDayEntry(
                    vocabularyId = data["wordId"].orEmpty(),
                    word = word,
                    meaning = meaning,
                    pronunciation = data["pronunciation"].orEmpty(),
                    partOfSpeech = data["partOfSpeech"].orEmpty(),
                    level = data["level"].orEmpty().ifBlank { "A1" },
                    exampleEn = data["exampleEn"].orEmpty(),
                    exampleBn = data["exampleBn"].orEmpty(),
                    dateKey = data["date"].orEmpty()
                )
                val slot = com.example.core.wordofday.WordOfTheDaySlot.fromId(data["slot"])
                com.example.core.wordofday.WordOfTheDayStorage.saveCurrentEntry(applicationContext, entry)
                com.example.core.wordofday.WordOfTheDayScheduler.postNotificationForEntry(
                    context = applicationContext,
                    entry = entry,
                    slot = slot,
                    dateKey = entry.dateKey.ifBlank {
                        com.example.core.wordofday.WordOfTheDayStorage.todayDateKey()
                    }
                )
            }
        }
    }

    companion object {
        private const val PREFS_NAME = "english_ai_fcm_token"
        private const val KEY_FCM_TOKEN = "fcm_token"

        fun saveCachedFcmToken(context: Context, token: String) {
            if (token.isBlank()) return
            context.applicationContext
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FCM_TOKEN, token.trim())
                .apply()
        }

        fun getCachedFcmToken(context: Context): String? {
            return context.applicationContext
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_FCM_TOKEN, null)
                ?.takeIf { it.isNotBlank() }
        }
    }
}
