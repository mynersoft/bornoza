package com.example.data.repository

import android.content.Context
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.CommunityApi
import com.example.core.network.api.CommunityCommentsPageDto
import com.example.core.network.api.CommunityCreateCommentResponseDto
import com.example.core.network.api.CommunityCreatePostResponseDto
import com.example.core.network.api.CommunityDeleteCommentResponseDto
import com.example.core.network.api.CommunityDeletePostResponseDto
import com.example.core.network.api.CommunityFeedPageDto
import com.example.core.network.api.CommunityLeaderboardResponseDto
import com.example.core.network.api.CommunityPostDto
import com.example.core.network.api.CommunityPublicProfileResponseDto
import com.example.core.network.api.CommunityToggleLikeResponseDto
import com.example.core.network.api.CreateCommentRequestDto
import com.example.core.network.api.CreatePostRequestDto
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.ReadingSaveWordRequestDto
import com.example.core.network.api.ReadingSaveWordResponseDto
import com.example.core.network.api.ReadingWordLookupDto
import com.example.core.network.api.WritingAssistantApi
import com.example.core.network.api.WritingCheckRequestDto
import com.example.core.network.api.WritingCheckResponseDto
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.data.local.FastJsonCache
import com.example.data.local.OfflineCoreProvider
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException

class CommunityRepository(context: Context) {
    private val appContext = context.applicationContext

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    private fun communityApi(): CommunityApi =
        OfflineCoreProvider.entryPointOrNull(appContext)?.communityApi()
            ?: throw IllegalStateException("Community API is not initialized.")

    private fun writingApi(): WritingAssistantApi =
        OfflineCoreProvider.entryPointOrNull(appContext)?.writingAssistantApi()
            ?: throw IllegalStateException("Writing Assistant API is not initialized.")

    private fun readingApi(): ReadingApi =
        OfflineCoreProvider.entryPointOrNull(appContext)?.readingApi()
            ?: throw IllegalStateException("Reading API is not initialized.")

    fun getCachedFeed(page: Int = 1): CommunityFeedPageDto? =
        FastJsonCache.get(appContext, currentUid(), "community_feed_p$page")

    fun getCachedLeaderboard(): CommunityLeaderboardResponseDto? =
        FastJsonCache.get(appContext, currentUid(), "community_leaderboard")

    fun getCachedPublicProfile(username: String): CommunityPublicProfileResponseDto? {
        val clean = username.trim().removePrefix("@").lowercase()
        if (clean.isBlank()) return null
        return FastJsonCache.get(appContext, currentUid(), "community_user_$clean")
    }

    suspend fun fetchFeed(page: Int = 1, limit: Int = 10): Result<CommunityFeedPageDto> =
        safeApiCall("Could not load community feed.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(communityApi().getPosts(page = page, limit = limit))
            if (page == 1) {
                FastJsonCache.put(appContext, currentUid(), "community_feed_p1", data)
            }
            data
        }

    suspend fun createPost(content: String): Result<CommunityCreatePostResponseDto> =
        safeApiCall("Could not publish post.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                communityApi().createPost(CreatePostRequestDto(content = content))
            )
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            FastJsonCache.remove(appContext, currentUid(), "community_leaderboard")
            data
        }

    suspend fun updatePost(postId: String, content: String): Result<CommunityPostDto> =
        safeApiCall("Could not update post.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                communityApi().updatePost(postId, CreatePostRequestDto(content = content))
            )
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            data.post
        }

    suspend fun deletePost(postId: String): Result<CommunityDeletePostResponseDto> =
        safeApiCall("Could not delete post.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(communityApi().deletePost(postId))
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            FastJsonCache.remove(appContext, currentUid(), "community_leaderboard")
            data
        }

    suspend fun toggleLike(postId: String): Result<CommunityToggleLikeResponseDto> =
        safeApiCall("Could not update like.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(communityApi().toggleLike(postId))
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            data
        }

    suspend fun fetchComments(postId: String, page: Int = 1, limit: Int = 30): Result<CommunityCommentsPageDto> =
        safeApiCall("Could not load comments.") {
            BackendResponseUnwrapper.unwrapEnvelope(communityApi().getComments(postId, page, limit))
        }

    suspend fun addComment(postId: String, content: String): Result<CommunityCreateCommentResponseDto> =
        safeApiCall("Could not post comment.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                communityApi().createComment(postId, CreateCommentRequestDto(content = content))
            )
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            data
        }

    suspend fun deleteComment(postId: String, commentId: String): Result<CommunityDeleteCommentResponseDto> =
        safeApiCall("Could not delete comment.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(communityApi().deleteComment(postId, commentId))
            FastJsonCache.remove(appContext, currentUid(), "community_feed_p1")
            data
        }

    suspend fun fetchLeaderboard(limit: Int = 20): Result<CommunityLeaderboardResponseDto> =
        safeApiCall("Could not load XP leaderboard.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(communityApi().getLeaderboard(limit = limit))
            FastJsonCache.put(appContext, currentUid(), "community_leaderboard", data)
            data
        }

    suspend fun fetchPublicProfile(
        username: String,
        page: Int = 1,
        limit: Int = 10
    ): Result<CommunityPublicProfileResponseDto> =
        safeApiCall("Could not load student profile.") {
            val clean = username.trim().removePrefix("@").lowercase()
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                communityApi().getUserProfile(username = clean, page = page, limit = limit)
            )
            if (page == 1) {
                FastJsonCache.put(appContext, currentUid(), "community_user_$clean", data)
            }
            data
        }

    suspend fun checkWriting(
        text: String,
        language: String = "en-US",
        maxChars: Int = 1000
    ): Result<WritingCheckResponseDto> =
        safeApiCall("Unable to check writing right now.") {
            BackendResponseUnwrapper.unwrapEnvelope(
                writingApi().checkWriting(
                    WritingCheckRequestDto(text = text, language = language, maxChars = maxChars)
                )
            )
        }

    suspend fun lookupWord(word: String): Result<ReadingWordLookupDto> =
        safeApiCall("Could not look up word meaning.") {
            val clean = word.trim()
            val cacheKey = "word_lookup_${clean.lowercase()}"
            FastJsonCache.get<ReadingWordLookupDto>(appContext, "shared_dict", cacheKey, maxAgeMs = 86_400_000L)
                ?.let { return@safeApiCall it }
            val data = BackendResponseUnwrapper.unwrapEnvelope(readingApi().lookupWord(word = clean))
            FastJsonCache.put(appContext, "shared_dict", cacheKey, data)
            data
        }

    suspend fun saveWordToVocabulary(
        word: String,
        meaningBn: String,
        pronunciation: String,
        partOfSpeech: String,
        example: String,
        level: String = "A1"
    ): Result<ReadingSaveWordResponseDto> =
        safeApiCall("Could not save word to vocabulary.") {
            BackendResponseUnwrapper.unwrapEnvelope(
                readingApi().saveWordToVocabulary(
                    ReadingSaveWordRequestDto(
                        word = word.trim(),
                        passageId = "",
                        meaningBn = meaningBn,
                        pronunciation = pronunciation,
                        partOfSpeech = partOfSpeech,
                        example = example,
                        level = level
                    )
                )
            )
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
}
