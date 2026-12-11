package com.example.feature.auth

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

object AuthPreferences {
    private const val PREFS_NAME = "english_ai_auth_prefs"
    private const val KEY_LAST_LOGIN_EMAIL = "last_login_email"
    private const val KEY_VERIFY_LATER_UIDS = "verify_later_uids"

    private val deferredUidsFlow = MutableStateFlow<Set<String>>(emptySet())
    @Volatile
    private var deferredLoaded = false

    internal fun normalizeEmail(raw: String?): String {
        val trimmed = raw?.trim().orEmpty()
        return if (trimmed.contains("@") && trimmed.contains(".")) trimmed else ""
    }

    private fun ensureDeferredLoaded(context: Context): Set<String> {
        if (!deferredLoaded) {
            synchronized(this) {
                if (!deferredLoaded) {
                    val saved = context.applicationContext
                        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .getStringSet(KEY_VERIFY_LATER_UIDS, emptySet())
                        ?.toSet()
                        .orEmpty()
                    deferredUidsFlow.value = saved
                    deferredLoaded = true
                }
            }
        }
        return deferredUidsFlow.value
    }

    fun observeDeferredUids(context: Context): StateFlow<Set<String>> {
        ensureDeferredLoaded(context)
        return deferredUidsFlow.asStateFlow()
    }

    fun isVerificationDeferred(context: Context, uid: String?): Boolean {
        val cleanUid = uid?.trim().orEmpty()
        if (cleanUid.isEmpty()) return false
        return cleanUid in ensureDeferredLoaded(context)
    }

    fun setVerificationDeferred(context: Context, uid: String?, deferred: Boolean) {
        val cleanUid = uid?.trim().orEmpty()
        if (cleanUid.isEmpty()) return
        synchronized(this) {
            val current = ensureDeferredLoaded(context).toMutableSet()
            if (deferred) {
                current.add(cleanUid)
            } else {
                current.remove(cleanUid)
            }
            val frozen = current.toSet()
            deferredUidsFlow.value = frozen
            context.applicationContext
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putStringSet(KEY_VERIFY_LATER_UIDS, frozen)
                .apply()
        }
    }

    fun saveLastLoginEmail(context: Context, email: String?) {
        val clean = normalizeEmail(email)
        if (clean.isEmpty()) return
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LAST_LOGIN_EMAIL, clean)
            .apply()
    }

    fun getLastLoginEmail(context: Context): String {
        val stored = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_LAST_LOGIN_EMAIL, "")
        return normalizeEmail(stored)
    }
}
