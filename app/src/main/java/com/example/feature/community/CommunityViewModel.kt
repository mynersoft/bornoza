package com.example.feature.community

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.api.CommunityCommentDto
import com.example.core.network.api.CommunityLeaderboardEntryDto
import com.example.core.network.api.CommunityPostDto
import com.example.core.network.api.CommunityProfileSummaryDto
import com.example.core.network.api.CommunityPublicUserProfileDto
import com.example.core.network.api.WritingMatchDto
import com.example.core.ui.SimpleTtsPlayer
import com.example.data.repository.CommunityRepository
import com.example.domain.model.ReadingWordLookup
import com.example.feature.reading.WordPopupState
import com.example.feature.writing.WritingMatchUtils
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class CommunityTab {
    FEED,
    LEADERBOARD
}

data class CommunityUiState(
    val selectedTab: CommunityTab = CommunityTab.FEED,
    val myProfile: CommunityProfileSummaryDto? = null,
    val posts: List<CommunityPostDto> = emptyList(),
    val page: Int = 1,
    val hasMore: Boolean = false,
    val isLoadingFeed: Boolean = false,
    val isLoadingMore: Boolean = false,
    val isRefreshing: Boolean = false,
    val feedError: String? = null,
    val bannerMessage: String? = null,
    val bannerIsError: Boolean = false,
    // Type-only composer with embedded Writing Assistant (paste disabled, max 1000 chars)
    val composerText: String = "",
    val composerLanguage: String = "en-US",
    val pasteWarning: String? = null,
    val isCheckingWriting: Boolean = false,
    val hasCheckedWriting: Boolean = false,
    val writingMatches: List<WritingMatchDto> = emptyList(),
    val isPublishingPost: Boolean = false,
    // Post editing
    val editingPostId: String? = null,
    val editDraft: String = "",
    val isSavingEdit: Boolean = false,
    // Comments bottom sheet
    val activeCommentsPost: CommunityPostDto? = null,
    val comments: List<CommunityCommentDto> = emptyList(),
    val isLoadingComments: Boolean = false,
    val commentDraft: String = "",
    val isSendingComment: Boolean = false,
    val commentsError: String? = null,
    // XP Leaderboard
    val leaderboardItems: List<CommunityLeaderboardEntryDto> = emptyList(),
    val myRank: Int = 0,
    val isLoadingLeaderboard: Boolean = false,
    val leaderboardError: String? = null,
    // Public profile (/u/{username})
    val publicProfileUsername: String = "",
    val publicProfile: CommunityPublicUserProfileDto? = null,
    val publicPosts: List<CommunityPostDto> = emptyList(),
    val isLoadingPublicProfile: Boolean = false,
    val publicProfileError: String? = null,
    // Reused Reading Word Popup for tapping any post word
    val wordPopup: WordPopupState = WordPopupState()
)

class CommunityViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = CommunityRepository(application)
    private val ttsPlayer = SimpleTtsPlayer(application)

    private val _uiState = MutableStateFlow(CommunityUiState())
    val uiState: StateFlow<CommunityUiState> = _uiState.asStateFlow()

    init {
        repository.getCachedFeed(page = 1)?.let { cached ->
            _uiState.update {
                it.copy(
                    posts = cached.items,
                    page = cached.page,
                    hasMore = cached.hasMore,
                    myProfile = cached.myProfile ?: it.myProfile,
                    isLoadingFeed = false
                )
            }
        }
        repository.getCachedLeaderboard()?.let { cached ->
            _uiState.update {
                it.copy(
                    leaderboardItems = cached.items,
                    myRank = cached.myRank,
                    myProfile = cached.myProfile ?: it.myProfile,
                    isLoadingLeaderboard = false
                )
            }
        }
    }

    fun prefetch() {
        loadFeed(refresh = false, silent = true)
        loadLeaderboard(silent = true)
    }

    fun selectTab(tab: CommunityTab) {
        _uiState.update { it.copy(selectedTab = tab) }
        if (tab == CommunityTab.LEADERBOARD && _uiState.value.leaderboardItems.isEmpty()) {
            loadLeaderboard(silent = false)
        }
    }

    fun clearBanner() {
        _uiState.update { it.copy(bannerMessage = null, bannerIsError = false) }
    }

    fun loadFeed(refresh: Boolean = false, silent: Boolean = false) {
        if (_uiState.value.isLoadingFeed || _uiState.value.isRefreshing) return
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoadingFeed = !silent && !refresh && it.posts.isEmpty(),
                    isRefreshing = refresh,
                    feedError = if (silent) it.feedError else null
                )
            }
            repository.fetchFeed(page = 1, limit = 10)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            posts = res.items,
                            page = res.page,
                            hasMore = res.hasMore,
                            myProfile = res.myProfile ?: it.myProfile,
                            isLoadingFeed = false,
                            isRefreshing = false,
                            feedError = null
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingFeed = false,
                            isRefreshing = false,
                            feedError = if (it.posts.isEmpty() && !silent) err.message else null
                        )
                    }
                }
        }
    }

    fun loadMorePosts() {
        val current = _uiState.value
        if (current.isLoadingMore || !current.hasMore) return
        val nextPage = current.page + 1
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingMore = true) }
            repository.fetchFeed(page = nextPage, limit = 10)
                .onSuccess { res ->
                    _uiState.update { state ->
                        val existingIds = state.posts.mapTo(HashSet()) { it.id }
                        val merged = state.posts + res.items.filterNot { it.id in existingIds }
                        state.copy(
                            posts = merged,
                            page = res.page,
                            hasMore = res.hasMore,
                            myProfile = res.myProfile ?: state.myProfile,
                            isLoadingMore = false
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingMore = false,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun updateComposerText(newText: String) {
        val currentText = _uiState.value.composerText
        // Anti-paste guard matching web community behavior
        if (newText.length - currentText.length >= 25) {
            _uiState.update {
                it.copy(
                    pasteWarning = "Paste is disabled in Community — type in English to practice writing!"
                )
            }
            return
        }
        val clipped = if (newText.length > 1000) newText.take(1000) else newText
        _uiState.update {
            it.copy(
                composerText = clipped,
                pasteWarning = null,
                hasCheckedWriting = false,
                writingMatches = emptyList()
            )
        }
    }

    fun selectComposerLanguage(language: String) {
        if (_uiState.value.composerLanguage == language) return
        _uiState.update {
            it.copy(
                composerLanguage = language,
                hasCheckedWriting = false,
                writingMatches = emptyList()
            )
        }
    }

    fun checkComposerWriting() {
        val text = _uiState.value.composerText.trim()
        if (text.length < 3 || _uiState.value.isCheckingWriting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isCheckingWriting = true, bannerMessage = null) }
            repository.checkWriting(
                text = text,
                language = _uiState.value.composerLanguage,
                maxChars = 1000
            ).onSuccess { res ->
                _uiState.update {
                    it.copy(
                        isCheckingWriting = false,
                        hasCheckedWriting = true,
                        writingMatches = res.matches
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isCheckingWriting = false,
                        bannerMessage = err.message,
                        bannerIsError = true
                    )
                }
            }
        }
    }

    fun applyComposerSuggestion(match: WritingMatchDto, replacement: String) {
        val updated = WritingMatchUtils.applySingleCorrection(_uiState.value.composerText, match, replacement)
        _uiState.update {
            it.copy(
                composerText = updated.take(1000),
                writingMatches = it.writingMatches.filterNot { m -> m == match }
            )
        }
    }

    fun applyAllComposerCorrections() {
        val current = _uiState.value
        if (current.writingMatches.isEmpty()) return
        val updated = WritingMatchUtils.applyAllCorrections(current.composerText, current.writingMatches)
        _uiState.update {
            it.copy(
                composerText = updated.take(1000),
                writingMatches = emptyList(),
                hasCheckedWriting = false
            )
        }
    }

    fun publishPost() {
        val text = _uiState.value.composerText.trim()
        if (text.length < 5) {
            _uiState.update {
                it.copy(
                    bannerMessage = "Write at least 5 characters in English to share with the community.",
                    bannerIsError = true
                )
            }
            return
        }
        if (_uiState.value.isPublishingPost) return
        viewModelScope.launch {
            _uiState.update { it.copy(isPublishingPost = true, bannerMessage = null) }
            repository.createPost(text)
                .onSuccess { res ->
                    _uiState.update { state ->
                        val updatedPosts = listOf(res.post) + state.posts.filterNot { it.id == res.post.id }
                        state.copy(
                            posts = updatedPosts,
                            myProfile = res.xpSummary ?: state.myProfile,
                            composerText = "",
                            pasteWarning = null,
                            hasCheckedWriting = false,
                            writingMatches = emptyList(),
                            isPublishingPost = false,
                            bannerMessage = "Post published! XP awarded.",
                            bannerIsError = false
                        )
                    }
                    loadLeaderboard(silent = true)
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isPublishingPost = false,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun startEditingPost(post: CommunityPostDto) {
        _uiState.update {
            it.copy(
                editingPostId = post.id,
                editDraft = post.content
            )
        }
    }

    fun cancelEditingPost() {
        _uiState.update { it.copy(editingPostId = null, editDraft = "") }
    }

    fun updateEditDraft(value: String) {
        _uiState.update { it.copy(editDraft = value.take(1000)) }
    }

    fun saveEditedPost() {
        val postId = _uiState.value.editingPostId ?: return
        val content = _uiState.value.editDraft.trim()
        if (content.length < 5 || _uiState.value.isSavingEdit) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSavingEdit = true) }
            repository.updatePost(postId, content)
                .onSuccess { updated ->
                    _uiState.update { state ->
                        state.copy(
                            posts = state.posts.map { if (it.id == postId) updated else it },
                            publicPosts = state.publicPosts.map { if (it.id == postId) updated else it },
                            editingPostId = null,
                            editDraft = "",
                            isSavingEdit = false,
                            bannerMessage = "Post updated.",
                            bannerIsError = false
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isSavingEdit = false,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun deletePost(postId: String) {
        val snapshotFeed = _uiState.value.posts
        val snapshotPublic = _uiState.value.publicPosts
        _uiState.update { state ->
            state.copy(
                posts = state.posts.filterNot { it.id == postId },
                publicPosts = state.publicPosts.filterNot { it.id == postId }
            )
        }
        viewModelScope.launch {
            repository.deletePost(postId)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            myProfile = res.xpSummary ?: it.myProfile,
                            bannerMessage = "Post removed.",
                            bannerIsError = false
                        )
                    }
                    loadLeaderboard(silent = true)
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            posts = snapshotFeed,
                            publicPosts = snapshotPublic,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun toggleLike(postId: String) {
        val beforePosts = _uiState.value.posts
        val beforePublicPosts = _uiState.value.publicPosts

        fun List<CommunityPostDto>.applyOptimistic(): List<CommunityPostDto> = map { post ->
            if (post.id == postId) {
                val nextLiked = !post.likedByMe
                val nextCount = (post.likeCount + if (nextLiked) 1 else -1).coerceAtLeast(0)
                post.copy(likedByMe = nextLiked, likeCount = nextCount)
            } else post
        }

        _uiState.update {
            it.copy(
                posts = it.posts.applyOptimistic(),
                publicPosts = it.publicPosts.applyOptimistic()
            )
        }

        viewModelScope.launch {
            repository.toggleLike(postId)
                .onSuccess { res ->
                    fun List<CommunityPostDto>.reconcile(): List<CommunityPostDto> = map { post ->
                        if (post.id == postId) {
                            post.copy(
                                likedByMe = res.likedByMe,
                                likeCount = res.likeCount,
                                author = if (res.authorXp != null) {
                                    post.author.copy(communityXp = res.authorXp)
                                } else {
                                    post.author
                                }
                            )
                        } else post
                    }
                    _uiState.update { state ->
                        state.copy(
                            posts = state.posts.reconcile(),
                            publicPosts = state.publicPosts.reconcile(),
                            myProfile = res.xpSummary ?: state.myProfile
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            posts = beforePosts,
                            publicPosts = beforePublicPosts,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun openComments(post: CommunityPostDto) {
        _uiState.update {
            it.copy(
                activeCommentsPost = post,
                comments = emptyList(),
                isLoadingComments = true,
                commentDraft = "",
                commentsError = null
            )
        }
        viewModelScope.launch {
            repository.fetchComments(post.id)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            comments = res.items,
                            isLoadingComments = false,
                            commentsError = null
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingComments = false,
                            commentsError = err.message
                        )
                    }
                }
        }
    }

    fun closeComments() {
        _uiState.update {
            it.copy(
                activeCommentsPost = null,
                comments = emptyList(),
                commentDraft = "",
                commentsError = null
            )
        }
    }

    fun updateCommentDraft(draft: String) {
        _uiState.update { it.copy(commentDraft = draft.take(500)) }
    }

    fun sendComment() {
        val post = _uiState.value.activeCommentsPost ?: return
        val content = _uiState.value.commentDraft.trim()
        if (content.isBlank() || _uiState.value.isSendingComment) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSendingComment = true, commentsError = null) }
            repository.addComment(post.id, content)
                .onSuccess { res ->
                    _uiState.update { state ->
                        val updatedPosts = state.posts.map {
                            if (it.id == post.id) it.copy(commentCount = res.commentCount) else it
                        }
                        val updatedPublic = state.publicPosts.map {
                            if (it.id == post.id) it.copy(commentCount = res.commentCount) else it
                        }
                        state.copy(
                            comments = state.comments + res.comment,
                            commentDraft = "",
                            isSendingComment = false,
                            posts = updatedPosts,
                            publicPosts = updatedPublic,
                            activeCommentsPost = post.copy(commentCount = res.commentCount),
                            myProfile = res.xpSummary ?: state.myProfile
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isSendingComment = false,
                            commentsError = err.message
                        )
                    }
                }
        }
    }

    fun deleteComment(commentId: String) {
        val post = _uiState.value.activeCommentsPost ?: return
        viewModelScope.launch {
            repository.deleteComment(post.id, commentId)
                .onSuccess { res ->
                    _uiState.update { state ->
                        state.copy(
                            comments = state.comments.filterNot { it.id == commentId },
                            posts = state.posts.map {
                                if (it.id == post.id) it.copy(commentCount = res.commentCount) else it
                            },
                            publicPosts = state.publicPosts.map {
                                if (it.id == post.id) it.copy(commentCount = res.commentCount) else it
                            },
                            activeCommentsPost = post.copy(commentCount = res.commentCount),
                            myProfile = res.xpSummary ?: state.myProfile
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(commentsError = err.message) }
                }
        }
    }

    fun loadLeaderboard(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent && _uiState.value.leaderboardItems.isEmpty()) {
                _uiState.update { it.copy(isLoadingLeaderboard = true, leaderboardError = null) }
            }
            repository.fetchLeaderboard(limit = 20)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            leaderboardItems = res.items,
                            myRank = res.myRank,
                            myProfile = res.myProfile ?: it.myProfile,
                            isLoadingLeaderboard = false,
                            leaderboardError = null
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingLeaderboard = false,
                            leaderboardError = if (it.leaderboardItems.isEmpty() && !silent) err.message else null
                        )
                    }
                }
        }
    }

    fun loadPublicProfile(username: String) {
        val clean = username.trim().removePrefix("@").lowercase()
        if (clean.isBlank()) return
        val cached = repository.getCachedPublicProfile(clean)
        _uiState.update {
            it.copy(
                publicProfileUsername = clean,
                publicProfile = cached?.profile ?: if (it.publicProfileUsername == clean) it.publicProfile else null,
                publicPosts = cached?.posts?.items ?: if (it.publicProfileUsername == clean) it.publicPosts else emptyList(),
                isLoadingPublicProfile = cached == null,
                publicProfileError = null
            )
        }
        viewModelScope.launch {
            repository.fetchPublicProfile(clean, page = 1, limit = 15)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            publicProfile = res.profile,
                            publicPosts = res.posts.items,
                            isLoadingPublicProfile = false,
                            publicProfileError = null
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingPublicProfile = false,
                            publicProfileError = if (it.publicProfile == null) err.message else null
                        )
                    }
                }
        }
    }

    // Reuses Reading's WordPopupState + WordPopupSheet on every post word tap!
    fun onWordTapped(rawWord: String) {
        val clean = rawWord.trim().replace(Regex("^[^A-Za-z]+|[^A-Za-z'’-]+$"), "")
        if (clean.isBlank()) return
        _uiState.update {
            it.copy(
                wordPopup = WordPopupState(
                    isVisible = true,
                    word = clean,
                    isLoading = true
                )
            )
        }
        viewModelScope.launch {
            repository.lookupWord(clean)
                .onSuccess { dto ->
                    val domain = ReadingWordLookup(
                        word = dto.word.ifBlank { clean },
                        found = dto.found,
                        meaningBn = dto.meaningBn,
                        pronunciation = dto.pronunciation,
                        partOfSpeech = dto.partOfSpeech,
                        example = dto.example,
                        existingVocabularyId = dto.existingVocabularyId,
                        inUserVocabulary = dto.inUserVocabulary
                    )
                    _uiState.update {
                        it.copy(
                            wordPopup = WordPopupState(
                                isVisible = true,
                                word = domain.word,
                                isLoading = false,
                                lookup = domain,
                                savedDone = domain.inUserVocabulary
                            )
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            wordPopup = WordPopupState(
                                isVisible = true,
                                word = clean,
                                isLoading = false,
                                error = err.message
                            )
                        )
                    }
                }
        }
    }

    fun listenPopupWord() {
        val w = _uiState.value.wordPopup.word
        if (w.isNotBlank()) ttsPlayer.speak(w)
    }

    fun savePopupWordToVocabulary() {
        val popup = _uiState.value.wordPopup
        if (popup.isSaving || popup.savedDone) return
        val lookup = popup.lookup
        viewModelScope.launch {
            _uiState.update { it.copy(wordPopup = popup.copy(isSaving = true, error = null)) }
            repository.saveWordToVocabulary(
                word = lookup?.word?.ifBlank { popup.word } ?: popup.word,
                meaningBn = lookup?.meaningBn.orEmpty(),
                pronunciation = lookup?.pronunciation.orEmpty(),
                partOfSpeech = lookup?.partOfSpeech.orEmpty(),
                example = lookup?.example.orEmpty(),
                level = "A1"
            ).onSuccess { res ->
                _uiState.update { state ->
                    state.copy(
                        wordPopup = state.wordPopup.copy(
                            isSaving = false,
                            savedDone = true,
                            message = if (res.alreadyExisted) {
                                "Already saved in your Vocabulary deck."
                            } else {
                                "Saved to your Vocabulary deck!"
                            }
                        )
                    )
                }
            }.onFailure { err ->
                _uiState.update { state ->
                    state.copy(
                        wordPopup = state.wordPopup.copy(
                            isSaving = false,
                            error = err.message
                        )
                    )
                }
            }
        }
    }

    fun dismissWordPopup() {
        _uiState.update { it.copy(wordPopup = WordPopupState()) }
    }

    override fun onCleared() {
        super.onCleared()
        ttsPlayer.shutdown()
    }
}
