package com.example.feature.admin

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.feature.listening.AdminListeningSummary
import com.example.feature.listening.ListeningApi
import com.example.feature.listening.ListeningVideoDraft
import com.example.feature.listening.ListeningVideoItem
import com.example.feature.listening.YouTubeUrlParser
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
data class AdminListeningUiState(
    val isLoading: Boolean = false,
    val isSaving: Boolean = false,
    val videos: List<ListeningVideoItem> = emptyList(),
    val summary: AdminListeningSummary = AdminListeningSummary(),
    val searchQuery: String = "",
    val statusFilter: String = "all",
    val busyVideoId: String? = null,
    val error: String? = null,
    val message: String? = null
)

class AdminListeningViewModel : ViewModel() {

    private val _state = MutableStateFlow(AdminListeningUiState())
    val state: StateFlow<AdminListeningUiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var searchDebounceJob: Job? = null
    private var initialized = false

    fun loadInitial() {
        if (initialized) return
        initialized = true
        fetchVideos()
    }

    fun refresh() {
        fetchVideos()
    }

    fun onSearchChange(query: String) {
        _state.update { it.copy(searchQuery = query) }
        searchDebounceJob?.cancel()
        searchDebounceJob = viewModelScope.launch {
            delay(320L)
            fetchVideos()
        }
    }

    fun onStatusFilterChange(status: String) {
        if (_state.value.statusFilter == status) return
        _state.update { it.copy(statusFilter = status) }
        fetchVideos()
    }

    fun saveVideo(
        editingId: String?,
        draft: ListeningVideoDraft,
        onSaved: () -> Unit
    ) {
        if (draft.title.trim().length < 2) {
            _state.update { it.copy(error = "Title must be at least 2 characters.") }
            return
        }
        if (YouTubeUrlParser.extractVideoId(draft.youtubeUrl) == null) {
            _state.update {
                it.copy(error = "Please enter a valid YouTube URL or 11-character video ID.")
            }
            return
        }

        _state.update { it.copy(isSaving = true, error = null) }
        viewModelScope.launch {
            val result = if (editingId.isNullOrBlank()) {
                ListeningApi.createVideo(draft)
            } else {
                ListeningApi.updateVideo(editingId, draft)
            }
            result
                .onSuccess { res ->
                    _state.update { it.copy(isSaving = false, message = res.message) }
                    onSaved()
                    fetchVideos()
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            isSaving = false,
                            error = err.toUserFriendlyBackendMessage("Could not save video.")
                        )
                    }
                }
        }
    }

    fun togglePublish(video: ListeningVideoItem) {
        if (_state.value.busyVideoId == video.id) return
        _state.update { it.copy(busyVideoId = video.id, error = null) }
        viewModelScope.launch {
            ListeningApi.setPublished(video.id, !video.isPublished)
                .onSuccess { res ->
                    _state.update { it.copy(busyVideoId = null, message = res.message) }
                    fetchVideos()
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            busyVideoId = null,
                            error = err.toUserFriendlyBackendMessage("Could not update status.")
                        )
                    }
                }
        }
    }

    fun deleteVideo(videoId: String) {
        if (_state.value.busyVideoId == videoId) return
        _state.update { it.copy(busyVideoId = videoId, error = null) }
        viewModelScope.launch {
            ListeningApi.deleteVideo(videoId)
                .onSuccess { msg ->
                    _state.update { it.copy(busyVideoId = null, message = msg) }
                    fetchVideos()
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            busyVideoId = null,
                            error = err.toUserFriendlyBackendMessage("Could not delete video.")
                        )
                    }
                }
        }
    }

    fun clearBanner() {
        _state.update { it.copy(error = null, message = null) }
    }

    private fun fetchVideos() {
        loadJob?.cancel()
        val snapshot = _state.value
        _state.update { it.copy(isLoading = true, error = null) }
        loadJob = viewModelScope.launch {
            ListeningApi.listAdminVideos(
                status = snapshot.statusFilter,
                search = snapshot.searchQuery
            ).onSuccess { res ->
                _state.update {
                    it.copy(
                        isLoading = false,
                        videos = res.videos,
                        summary = res.summary,
                        error = null
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isLoading = false,
                        error = err.toUserFriendlyBackendMessage("Could not load listening videos.")
                    )
                }
            }
        }
    }
}
