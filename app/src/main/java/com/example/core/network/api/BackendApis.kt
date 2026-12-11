package com.example.core.network.api

import com.example.core.network.ApiEnvelope
import com.example.core.network.ApiJson
import com.example.data.repository.BackendApiException
import kotlinx.serialization.json.JsonObject
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.Headers
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

internal const val HEADER_NO_AUTH = "X-No-Auth"
internal const val HEADER_IDEMPOTENT = "X-Idempotent"

interface VocabularyApi {
    @GET("/api/vocabulary/dashboard")
    suspend fun getDashboard(
        @Header("Cache-Control") cacheControl: String? = null
    ): Response<ApiEnvelope<VocabDashboardDto>>

    @GET("/api/vocabulary/daily")
    suspend fun getLearnSession(
        @Query("limit") limit: Int = 20,
        @Query("categoryId") categoryId: String? = null,
        @Query("level") level: String? = null
    ): Response<ApiEnvelope<VocabLearnSessionDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/vocabulary/learn")
    suspend fun submitLearnWord(
        @Body body: LearnWordRequestDto
    ): Response<ApiEnvelope<VocabLearnActionResponseDto>>

    @GET("/api/vocabulary/review/due")
    suspend fun getReviewQueue(
        @Query("tab") tab: String = "due",
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 30
    ): Response<ApiEnvelope<ReviewTabResponseDto>>

    @POST("/api/vocabulary/review")
    suspend fun submitReview(
        @Body body: ReviewWordRequestDto
    ): Response<ApiEnvelope<VocabLearnActionResponseDto>>

    @GET("/api/vocabulary/words")
    suspend fun getWords(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 20,
        @Query("level") level: String? = null,
        @Query("categoryId") categoryId: String? = null,
        @Query("search") search: String? = null
    ): Response<ApiEnvelope<PaginatedVocabWordsDto>>

    @GET("/api/vocabulary/words/{id}")
    suspend fun getWordDetail(
        @Path("id") wordId: String
    ): Response<ApiEnvelope<VocabWordDetailEnvelopeDto>>

    @GET("/api/vocabulary/categories")
    suspend fun getCategories(): Response<ApiEnvelope<VocabCategoriesResponseDto>>

    @GET("/api/vocabulary/favorites")
    suspend fun getFavorites(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): Response<ApiEnvelope<PaginatedVocabWordsDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/vocabulary/favorites")
    suspend fun toggleFavorite(
        @Body body: ToggleFavoriteRequestDto
    ): Response<ApiEnvelope<ToggleFavoriteResponseDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @DELETE("/api/vocabulary/favorites")
    suspend fun removeFavorite(
        @Query("vocabularyId") vocabularyId: String
    ): Response<ApiEnvelope<ToggleFavoriteResponseDto>>

    @GET("/api/vocabulary/quiz")
    suspend fun generateQuiz(
        @Query("type") type: String = "mixed",
        @Query("count") count: Int = 5,
        @Query("level") level: String? = null,
        @Query("categoryId") categoryId: String? = null
    ): Response<ApiEnvelope<QuizSessionDto>>

    @POST("/api/vocabulary/quiz")
    suspend fun submitQuiz(
        @Body body: QuizSubmitRequestDto
    ): Response<ApiEnvelope<QuizSubmitResponseDto>>

    @GET("/api/vocabulary/progress")
    suspend fun getProgressAnalytics(): Response<ApiEnvelope<VocabProgressAnalyticsDto>>

    @GET("/api/vocabulary/settings")
    suspend fun getSettings(): Response<ApiEnvelope<VocabSettingsEnvelopeDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @PUT("/api/vocabulary/settings")
    suspend fun updateSettings(
        @Body body: VocabSettingsDto
    ): Response<ApiEnvelope<VocabSettingsEnvelopeDto>>
}

interface ReadingApi {
    @GET("/api/v1/reading/dashboard")
    suspend fun getDashboard(): Response<ApiEnvelope<ReadingDashboardDto>>

    @GET("/api/v1/reading/passages")
    suspend fun getPassages(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 15,
        @Query("level") level: String? = null,
        @Query("categoryId") categoryId: String? = null,
        @Query("search") search: String? = null
    ): Response<ApiEnvelope<PaginatedReadingPassagesDto>>

    @GET("/api/v1/reading/passages/{id}")
    suspend fun getPassageDetail(
        @Path("id") passageId: String
    ): Response<ApiEnvelope<ReadingPassageBundleDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/v1/reading/passages/{id}/progress")
    suspend fun saveProgress(
        @Path("id") passageId: String,
        @Body body: ReadingProgressRequestDto
    ): Response<ApiEnvelope<ReadingUserProgressDto>>

    @POST("/api/v1/reading/passages/{id}/attempt")
    suspend fun submitAttempt(
        @Path("id") passageId: String,
        @Body body: ReadingAttemptRequestDto
    ): Response<ApiEnvelope<ReadingAttemptResponseDto>>

    @GET("/api/v1/reading/word-lookup")
    suspend fun lookupWord(
        @Query("word") word: String,
        @Query("passageId") passageId: String? = null
    ): Response<ApiEnvelope<ReadingWordLookupDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/v1/reading/vocabulary/save")
    suspend fun saveWordToVocabulary(
        @Body body: ReadingSaveWordRequestDto
    ): Response<ApiEnvelope<ReadingSaveWordResponseDto>>

    @GET("/api/v1/reading/settings")
    suspend fun getSettings(): Response<ApiEnvelope<ReadingSettingsEnvelopeDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @PUT("/api/v1/reading/settings")
    suspend fun updateSettings(
        @Body body: ReadingSettingsDto
    ): Response<ApiEnvelope<ReadingSettingsEnvelopeDto>>
}

interface PatternApi {
    @Headers("$HEADER_NO_AUTH: true")
    @GET("/api/v1/patterns")
    suspend fun getPatterns(): Response<List<PatternSummaryDto>>

    @Headers("$HEADER_NO_AUTH: true")
    @GET("/api/v1/patterns/{id}")
    suspend fun getPatternDetail(
        @Path("id") patternId: String
    ): Response<PatternDetailDto>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/v1/patterns/{id}/progress")
    suspend fun savePatternProgress(
        @Path("id") patternId: String,
        @Body body: PatternProgressRequestDto
    ): Response<PatternProgressResponseDto>
}

interface CourseApi {
    @GET("/api/courses")
    suspend fun getCourses(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 20,
        @Query("level") level: String = "ALL",
        @Query("category") category: String? = null,
        @Query("search") search: String? = null,
        @Query("updatedAfter") updatedAfter: String? = null
    ): Response<ApiEnvelope<StudentCourseListDto>>

    @GET("/api/courses/{id}")
    suspend fun getCourseDetail(
        @Path("id") courseId: String,
        @Query("updatedAfter") updatedAfter: String? = null
    ): Response<ApiEnvelope<CourseDetailResponseDto>>

    @GET("/api/lessons/{id}")
    suspend fun getLessonDetail(
        @Path("id") lessonId: String
    ): Response<ApiEnvelope<LessonDetailResponseDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/lessons/{id}/progress")
    suspend fun saveLessonProgress(
        @Path("id") lessonId: String,
        @Body body: LessonProgressRequestDto
    ): Response<ApiEnvelope<LessonProgressResponseDto>>
}

interface StudentApi {
    @GET("/api/v1/student/dashboard")
    suspend fun getDashboard(): Response<ApiEnvelope<JsonObject>>

    @GET("/api/v1/student/profile")
    suspend fun getProfile(): Response<ApiEnvelope<StudentProfileEnvelopeDto>>

    @PATCH("/api/v1/student/profile")
    suspend fun patchProfile(
        @Body body: UpdateStudentProfileRequestDto
    ): Response<ApiEnvelope<StudentProfileEnvelopeDto>>

    @POST("/api/v1/student/activity")
    suspend fun recordActivity(
        @Body body: StudentActivityRequestDto
    ): Response<ApiEnvelope<StudentActivityResponseDto>>
}

interface CommunityApi {
    @GET("/api/v1/community/posts")
    suspend fun getPosts(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 10
    ): Response<ApiEnvelope<CommunityFeedPageDto>>

    @POST("/api/v1/community/posts")
    suspend fun createPost(
        @Body body: CreatePostRequestDto
    ): Response<ApiEnvelope<CommunityCreatePostResponseDto>>

    @PATCH("/api/v1/community/posts/{postId}")
    suspend fun updatePost(
        @Path("postId") postId: String,
        @Body body: CreatePostRequestDto
    ): Response<ApiEnvelope<CommunityPostEnvelopeDto>>

    @DELETE("/api/v1/community/posts/{postId}")
    suspend fun deletePost(
        @Path("postId") postId: String
    ): Response<ApiEnvelope<CommunityDeletePostResponseDto>>

    @POST("/api/v1/community/posts/{postId}/like")
    suspend fun toggleLike(
        @Path("postId") postId: String
    ): Response<ApiEnvelope<CommunityToggleLikeResponseDto>>

    @GET("/api/v1/community/posts/{postId}/comments")
    suspend fun getComments(
        @Path("postId") postId: String,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 20
    ): Response<ApiEnvelope<CommunityCommentsPageDto>>

    @POST("/api/v1/community/posts/{postId}/comments")
    suspend fun createComment(
        @Path("postId") postId: String,
        @Body body: CreateCommentRequestDto
    ): Response<ApiEnvelope<CommunityCreateCommentResponseDto>>

    @DELETE("/api/v1/community/posts/{postId}/comments/{commentId}")
    suspend fun deleteComment(
        @Path("postId") postId: String,
        @Path("commentId") commentId: String
    ): Response<ApiEnvelope<CommunityDeleteCommentResponseDto>>

    @GET("/api/v1/community/leaderboard")
    suspend fun getLeaderboard(
        @Query("limit") limit: Int = 20
    ): Response<ApiEnvelope<CommunityLeaderboardResponseDto>>

    @GET("/api/v1/community/users/{username}")
    suspend fun getUserProfile(
        @Path("username") username: String,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 10
    ): Response<ApiEnvelope<CommunityPublicProfileResponseDto>>
}

interface WritingAssistantApi {
    @POST("/api/v1/writing-assistant/check")
    suspend fun checkWriting(
        @Body body: WritingCheckRequestDto
    ): Response<ApiEnvelope<WritingCheckResponseDto>>
}

interface DailyPlanApi {
    @GET("/api/v1/student/daily-plan")
    suspend fun getDailyPlan(): Response<ApiEnvelope<DailyPlanDto>>

    @Headers("$HEADER_IDEMPOTENT: true")
    @POST("/api/v1/student/daily-plan")
    suspend fun recordStrandProgress(
        @Body body: DailyPlanProgressRequestDto
    ): Response<ApiEnvelope<DailyPlanProgressResponseDto>>

    @GET("/api/v1/student/placement")
    suspend fun getPlacement(): Response<ApiEnvelope<PlacementStateDto>>

    @POST("/api/v1/student/placement")
    suspend fun submitPlacement(
        @Body body: PlacementSubmitRequestDto
    ): Response<ApiEnvelope<PlacementSubmitResponseDto>>

    @GET("/api/v1/student/mistakes")
    suspend fun getSpeakingMistakes(
        @Query("limit") limit: Int = 15
    ): Response<ApiEnvelope<SpeakingMistakesListResponseDto>>

    @POST("/api/v1/student/mistakes")
    suspend fun reviewSpeakingMistake(
        @Body body: MistakeReviewRequestDto
    ): Response<ApiEnvelope<MistakeReviewResponseDto>>
}

interface NotificationApi {
    @GET("/api/v1/notifications")
    suspend fun getNotifications(
        @Query("limit") limit: Int = 30
    ): Response<ApiEnvelope<NotificationsListResponseDto>>

    @PATCH("/api/v1/notifications/read-all")
    suspend fun markAllRead(): Response<ApiEnvelope<NotificationReadAllResponseDto>>

    @PATCH("/api/v1/notifications/{id}")
    suspend fun markRead(
        @Path("id") notificationId: String
    ): Response<ApiEnvelope<NotificationSingleResponseDto>>

    @DELETE("/api/v1/notifications/{id}")
    suspend fun deleteNotification(
        @Path("id") notificationId: String
    ): Response<ApiEnvelope<NotificationDeleteResponseDto>>
}

object BackendResponseUnwrapper {

    fun <T> unwrapEnvelope(response: Response<ApiEnvelope<T>>): T {
        if (!response.isSuccessful) {
            throw parseHttpError(response)
        }
        val body = response.body()
            ?: throw BackendApiException(
                "Received an empty response from the server.",
                "EMPTY_RESPONSE",
                response.code()
            )
        if (!body.success) {
            throw BackendApiException(
                body.error?.message?.takeIf { it.isNotBlank() } ?: "Request failed (${response.code()})",
                body.error?.code,
                response.code()
            )
        }
        return body.data ?: throw BackendApiException(
            "Received an unexpected response from the server.",
            "INVALID_RESPONSE",
            response.code()
        )
    }

    fun <T> unwrapDirect(response: Response<T>): T {
        if (!response.isSuccessful) {
            throw parseHttpError(response)
        }
        return response.body() ?: throw BackendApiException(
            "Received an empty response from the server.",
            "EMPTY_RESPONSE",
            response.code()
        )
    }

    private fun parseHttpError(response: Response<*>): BackendApiException {
        val raw = runCatching { response.errorBody()?.string().orEmpty() }.getOrDefault("").trim()
        val parsed = if (raw.startsWith("{")) {
            runCatching { ApiJson.instance.decodeFromString<ApiEnvelope<JsonObject>>(raw) }.getOrNull()
        } else null
        val code = parsed?.error?.code?.takeIf { it.isNotBlank() }
        val message = parsed?.error?.message?.takeIf { it.isNotBlank() }
            ?: when {
                raw.startsWith("<") -> "Server error (${response.code()})"
                raw.isNotBlank() -> raw.take(160)
                else -> "Request failed (${response.code()})"
            }
        return BackendApiException(message, code, response.code())
    }
}
