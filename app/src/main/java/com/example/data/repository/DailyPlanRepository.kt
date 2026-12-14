package com.example.data.repository

import android.content.Context
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.DailyPlanApi
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.DailyPlanProgressRequestDto
import com.example.core.network.api.DailyPlanProgressResponseDto
import com.example.core.network.api.MistakeReviewRequestDto
import com.example.core.network.api.MistakeReviewResponseDto
import com.example.core.network.api.PlacementAnswerInputDto
import com.example.core.network.api.PlacementStateDto
import com.example.core.network.api.PlacementSubmitRequestDto
import com.example.core.network.api.PlacementSubmitResponseDto
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.data.local.FastJsonCache
import com.example.data.local.OfflineCoreProvider
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException

class DailyPlanRepository(context: Context) {
    private val appContext = context.applicationContext

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    private fun dailyPlanApi(): DailyPlanApi =
        OfflineCoreProvider.entryPointOrNull(appContext)?.dailyPlanApi()
            ?: throw IllegalStateException("Daily Plan API is not initialized.")

    fun getCachedDailyPlan(): DailyPlanDto? =
        FastJsonCache.get(appContext, currentUid(), CACHE_DAILY_PLAN, maxAgeMs = 12 * 3_600_000L)

    fun getCachedPlacement(): PlacementStateDto? =
        FastJsonCache.get(appContext, currentUid(), CACHE_PLACEMENT, maxAgeMs = 24 * 3_600_000L)

    suspend fun fetchDailyPlan(): Result<DailyPlanDto> =
        safeApiCall("Could not load your 10 min Goal revision session.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(dailyPlanApi().getDailyPlan())
            FastJsonCache.put(appContext, currentUid(), CACHE_DAILY_PLAN, data)
            data
        }

    suspend fun completeStrand(
        strandId: String,
        minutesAdded: Int = 5,
        dictationCount: Int = 0,
        wpm: Int = 0
    ): Result<DailyPlanProgressResponseDto> =
        safeApiCall("Could not save strand progress.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                dailyPlanApi().recordStrandProgress(
                    DailyPlanProgressRequestDto(
                        strandId = strandId,
                        minutesAdded = minutesAdded,
                        dictationCount = dictationCount,
                        wpm = wpm
                    )
                )
            )
            FastJsonCache.remove(appContext, currentUid(), CACHE_DAILY_PLAN)
            data
        }

    suspend fun fetchPlacement(): Result<PlacementStateDto> =
        safeApiCall("Could not load level placement check.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(dailyPlanApi().getPlacement())
            FastJsonCache.put(appContext, currentUid(), CACHE_PLACEMENT, data)
            data
        }

    suspend fun submitPlacement(answers: List<PlacementAnswerInputDto>): Result<PlacementSubmitResponseDto> =
        safeApiCall("Failed to save placement level.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                dailyPlanApi().submitPlacement(PlacementSubmitRequestDto(answers = answers))
            )
            FastJsonCache.remove(appContext, currentUid(), CACHE_DAILY_PLAN)
            FastJsonCache.remove(appContext, currentUid(), CACHE_PLACEMENT)
            data
        }

    suspend fun reviewSpeakingMistake(mistakeId: String, wasCorrect: Boolean): Result<MistakeReviewResponseDto> =
        safeApiCall("Could not update speaking mistake review.") {
            val data = BackendResponseUnwrapper.unwrapEnvelope(
                dailyPlanApi().reviewSpeakingMistake(
                    MistakeReviewRequestDto(mistakeId = mistakeId, wasCorrect = wasCorrect)
                )
            )
            FastJsonCache.remove(appContext, currentUid(), CACHE_DAILY_PLAN)
            data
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

    private companion object {
        const val CACHE_DAILY_PLAN = "student_daily_plan"
        const val CACHE_PLACEMENT = "student_placement"
    }
}
