package com.example.feature.listening

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.toUserFriendlyBackendMessage
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
data class ListeningUiState(
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
    val videos: List<ListeningVideoItem> = emptyList(),
    val selectedVideoId: String? = null,
    val summary: ListeningSummary = ListeningSummary(),
    val searchQuery: String = "",
    val selectedLevel: String = "ALL",
    val togglingVideoId: String? = null,
    val error: String? = null,
    val message: String? = null
) {
    val selectedVideo: ListeningVideoItem?
        get() = videos.firstOrNull { it.id == selectedVideoId } ?: videos.firstOrNull()
}

class ListeningViewModel : ViewModel() {

    private val _state = MutableStateFlow(ListeningUiState())
    val state: StateFlow<ListeningUiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var searchDebounceJob: Job? = null
    private var hasLoadedOnce = false

    fun loadIfNeeded() {
        if (hasLoadedOnce) return
        hasLoadedOnce = true
        fetchVideos(isRefresh = false)
    }

    fun refresh() {
        fetchVideos(isRefresh = true)
    }

    fun onSearchChange(query: String) {
        _state.update { it.copy(searchQuery = query) }
        searchDebounceJob?.cancel()
        searchDebounceJob = viewModelScope.launch {
            delay(320L)
            fetchVideos(isRefresh = false)
        }
    }

    fun onLevelSelected(level: String) {
        if (_state.value.selectedLevel == level) return
        _state.update { it.copy(selectedLevel = level) }
        fetchVideos(isRefresh = false)
    }

    fun selectVideo(videoId: String) {
        _state.update { it.copy(selectedVideoId = videoId) }
    }

    fun toggleCompleted(video: ListeningVideoItem) {
        if (_state.value.togglingVideoId == video.id) return
        val targetCompleted = !video.completed
        _state.update { it.copy(togglingVideoId = video.id, error = null) }
        viewModelScope.launch {
            ListeningApi.setCompleted(video.id, targetCompleted)
                .onSuccess { res ->
                    _state.update { current ->
                        val updatedVideos = current.videos.map { item ->
                            if (item.id == video.id) item.copy(completed = res.completed) else item
                        }
                        val delta = when {
                            res.completed && !video.completed -> 1
                            !res.completed && video.completed -> -1
                            else -> 0
                        }
                        val newCompleted = (current.summary.completed + delta)
                            .coerceIn(0, current.summary.total.coerceAtLeast(updatedVideos.size))
                        val newTotal = current.summary.total.coerceAtLeast(updatedVideos.size)
                        current.copy(
                            videos = updatedVideos,
                            summary = ListeningSummary(
                                total = newTotal,
                                completed = newCompleted,
                                remaining = (newTotal - newCompleted).coerceAtLeast(0)
                            ),
                            togglingVideoId = null,
                            message = if (res.completed) {
                                "Marked as watched."
                            } else {
                                "Removed from watched."
                            }
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            togglingVideoId = null,
                            error = err.toUserFriendlyBackendMessage("Could not update progress.")
                        )
                    }
                }
        }
    }

    fun clearBanner() {
        _state.update { it.copy(error = null, message = null) }
    }

    private fun fetchVideos(isRefresh: Boolean) {
        loadJob?.cancel()
        val snapshot = _state.value
        _state.update {
            it.copy(
                isLoading = !isRefresh && it.videos.isEmpty(),
                isRefreshing = isRefresh || it.videos.isNotEmpty(),
                error = null
            )
        }
        loadJob = viewModelScope.launch {
            ListeningApi.listVideos(
                level = snapshot.selectedLevel,
                search = snapshot.searchQuery
            ).onSuccess { feed ->
                _state.update { current ->
                    val keptSelection = current.selectedVideoId
                        ?.takeIf { id -> feed.videos.any { it.id == id } }
                        ?: feed.videos.firstOrNull()?.id
                    current.copy(
                        isLoading = false,
                        isRefreshing = false,
                        videos = feed.videos,
                        selectedVideoId = keptSelection,
                        summary = feed.summary,
                        error = null
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isLoading = false,
                        isRefreshing = false,
                        error = err.toUserFriendlyBackendMessage("Could not load listening videos.")
                    )
                }
            }
        }
    }
}
