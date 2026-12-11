package com.example.feature.notifications

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.api.StudentNotificationDto
import com.example.data.repository.NotificationRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class NotificationsUiState(
    val items: List<StudentNotificationDto> = emptyList(),
    val unreadCount: Int = 0,
    val isLoading: Boolean = false,
    val isBusy: Boolean = false,
    val error: String? = null
)

class NotificationsViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = NotificationRepository(application)

    private val _uiState = MutableStateFlow(NotificationsUiState())
    val uiState: StateFlow<NotificationsUiState> = _uiState.asStateFlow()

    init {
        repository.getCachedNotifications()?.let { cached ->
            _uiState.update {
                it.copy(
                    items = cached.items,
                    unreadCount = cached.unreadCount,
                    isLoading = false
                )
            }
        }
    }

    fun refresh(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent && _uiState.value.items.isEmpty()) {
                _uiState.update { it.copy(isLoading = true, error = null) }
            }
            repository.fetchNotifications(limit = 30)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            items = res.items,
                            unreadCount = res.unreadCount,
                            isLoading = false,
                            error = null
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            error = if (it.items.isEmpty()) err.message else null
                        )
                    }
                }
        }
    }

    fun markRead(notificationId: String) {
        if (notificationId.isBlank()) return
        // Optimistic update
        _uiState.update { state ->
            val updatedItems = state.items.map { item ->
                if (item.id == notificationId) item.copy(isRead = true) else item
            }
            val updatedUnread = updatedItems.count { !it.isRead }
            state.copy(items = updatedItems, unreadCount = updatedUnread)
        }
        viewModelScope.launch {
            repository.markRead(notificationId).onSuccess { res ->
                _uiState.update { state ->
                    val updatedItems = state.items.map { item ->
                        if (item.id == notificationId && res.notification != null) res.notification else item
                    }
                    state.copy(items = updatedItems, unreadCount = res.unreadCount)
                }
            }
        }
    }

    fun markAllRead() {
        if (_uiState.value.isBusy) return
        _uiState.update { state ->
            state.copy(
                isBusy = true,
                items = state.items.map { it.copy(isRead = true) },
                unreadCount = 0
            )
        }
        viewModelScope.launch {
            repository.markAllRead()
                .onSuccess { res ->
                    _uiState.update { it.copy(isBusy = false, unreadCount = res.unreadCount) }
                }
                .onFailure {
                    _uiState.update { it.copy(isBusy = false) }
                    refresh(silent = true)
                }
        }
    }

    fun deleteNotification(notificationId: String) {
        if (notificationId.isBlank()) return
        val snapshot = _uiState.value.items
        _uiState.update { state ->
            val filtered = state.items.filterNot { it.id == notificationId }
            state.copy(
                items = filtered,
                unreadCount = filtered.count { !it.isRead }
            )
        }
        viewModelScope.launch {
            repository.deleteNotification(notificationId)
                .onSuccess { res ->
                    _uiState.update { it.copy(unreadCount = res.unreadCount) }
                }
                .onFailure {
                    _uiState.update {
                        it.copy(
                            items = snapshot,
                            unreadCount = snapshot.count { n -> !n.isRead }
                        )
                    }
                }
        }
    }
}
