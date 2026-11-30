package com.example.data.local

import androidx.paging.PagingSource
import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface VocabularyDao {
    @Query(
        """
        SELECT * FROM vocabulary_items
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:topic = '' OR categoryId = :topic OR categoryName = :topic)
          AND (:favoritesOnly = 0 OR isFavorite = 1)
          AND (:search = '' OR word LIKE '%' || :search || '%' OR meaning LIKE '%' || :search || '%')
        ORDER BY sortOrder ASC, word ASC
        """
    )
    fun pagingWords(
        userId: String,
        level: String,
        topic: String,
        favoritesOnly: Int,
        search: String
    ): PagingSource<Int, VocabularyEntity>

    @Query(
        """
        SELECT * FROM vocabulary_items
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:topic = '' OR categoryId = :topic OR categoryName = :topic)
          AND (:favoritesOnly = 0 OR isFavorite = 1)
          AND (:search = '' OR word LIKE '%' || :search || '%' OR meaning LIKE '%' || :search || '%')
        ORDER BY sortOrder ASC, word ASC
        """
    )
    fun observeWords(
        userId: String,
        level: String = "",
        topic: String = "",
        favoritesOnly: Int = 0,
        search: String = ""
    ): Flow<List<VocabularyEntity>>

    @Query(
        """
        SELECT * FROM vocabulary_items
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:topic = '' OR categoryId = :topic OR categoryName = :topic)
          AND (:favoritesOnly = 0 OR isFavorite = 1)
          AND (:search = '' OR word LIKE '%' || :search || '%' OR meaning LIKE '%' || :search || '%')
        ORDER BY sortOrder ASC, word ASC
        LIMIT :limit OFFSET :offset
        """
    )
    suspend fun getWordsPage(
        userId: String,
        level: String,
        topic: String,
        favoritesOnly: Int,
        search: String,
        limit: Int,
        offset: Int
    ): List<VocabularyEntity>

    @Query(
        """
        SELECT COUNT(*) FROM vocabulary_items
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:topic = '' OR categoryId = :topic OR categoryName = :topic)
          AND (:favoritesOnly = 0 OR isFavorite = 1)
          AND (:search = '' OR word LIKE '%' || :search || '%' OR meaning LIKE '%' || :search || '%')
        """
    )
    suspend fun countWords(
        userId: String,
        level: String,
        topic: String,
        favoritesOnly: Int,
        search: String
    ): Int

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND isInDailyList = 1 ORDER BY sortOrder ASC")
    fun observeDailyWords(userId: String): Flow<List<VocabularyEntity>>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND isInDailyList = 1 ORDER BY sortOrder ASC")
    suspend fun getDailyWords(userId: String): List<VocabularyEntity>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND id = :wordId LIMIT 1")
    suspend fun getWordById(userId: String, wordId: String): VocabularyEntity?

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND LOWER(word) = LOWER(:word) LIMIT 1")
    suspend fun findByExactWord(userId: String, word: String): VocabularyEntity?

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND LOWER(word) LIKE LOWER(:prefix) || '%' ORDER BY LENGTH(word) ASC LIMIT 10")
    suspend fun searchByPrefix(userId: String, prefix: String): List<VocabularyEntity>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND status IN ('learning', 'review') ORDER BY nextReviewAt ASC, sortOrder ASC")
    suspend fun getDueAndLearningWords(userId: String): List<VocabularyEntity>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND wrongCount > 0 ORDER BY wrongCount DESC, sortOrder ASC")
    suspend fun getDifficultWords(userId: String): List<VocabularyEntity>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId AND status = 'mastered' ORDER BY sortOrder ASC")
    suspend fun getMasteredWords(userId: String): List<VocabularyEntity>

    @Query("SELECT * FROM vocabulary_items WHERE userId = :userId ORDER BY sortOrder ASC LIMIT :limit")
    suspend fun getAnyCachedWords(userId: String, limit: Int): List<VocabularyEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWords(items: List<VocabularyEntity>)

    @Query("UPDATE vocabulary_items SET isFavorite = :isFavorite, updatedAtMs = :updatedAtMs WHERE userId = :userId AND id = :wordId")
    suspend fun updateFavorite(userId: String, wordId: String, isFavorite: Boolean, updatedAtMs: Long)

    @Query("UPDATE vocabulary_items SET isInDailyList = 0 WHERE userId = :userId")
    suspend fun clearDailyFlags(userId: String)

    @Transaction
    suspend fun replaceDailySessionWords(userId: String, words: List<VocabularyEntity>) {
        clearDailyFlags(userId)
        if (words.isNotEmpty()) {
            upsertWords(words)
        }
    }

    @Query("SELECT * FROM vocabulary_categories WHERE userId = :userId ORDER BY name ASC")
    fun observeCategories(userId: String): Flow<List<VocabularyCategoryEntity>>

    @Query("SELECT * FROM vocabulary_categories WHERE userId = :userId ORDER BY name ASC")
    suspend fun getCategories(userId: String): List<VocabularyCategoryEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCategories(items: List<VocabularyCategoryEntity>)

    @Query("DELETE FROM vocabulary_items WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)

    @Query("DELETE FROM vocabulary_categories WHERE userId = :userId")
    suspend fun deleteCategoriesForUser(userId: String)
}

@Dao
interface ReadingDao {
    @Query(
        """
        SELECT * FROM reading_passages
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:categoryId = '' OR categoryId = :categoryId)
          AND (:search = '' OR title LIKE '%' || :search || '%' OR englishText LIKE '%' || :search || '%')
        ORDER BY updatedAtMs DESC, title ASC
        """
    )
    fun pagingPassages(
        userId: String,
        level: String,
        categoryId: String,
        search: String
    ): PagingSource<Int, ReadingEntity>

    @Query(
        """
        SELECT * FROM reading_passages
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:categoryId = '' OR categoryId = :categoryId)
          AND (:search = '' OR title LIKE '%' || :search || '%' OR englishText LIKE '%' || :search || '%')
        ORDER BY updatedAtMs DESC, title ASC
        """
    )
    fun observePassages(
        userId: String,
        level: String = "",
        categoryId: String = "",
        search: String = ""
    ): Flow<List<ReadingEntity>>

    @Query(
        """
        SELECT * FROM reading_passages
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:categoryId = '' OR categoryId = :categoryId)
          AND (:search = '' OR title LIKE '%' || :search || '%' OR englishText LIKE '%' || :search || '%')
        ORDER BY updatedAtMs DESC, title ASC
        LIMIT :limit OFFSET :offset
        """
    )
    suspend fun getPassagesPage(
        userId: String,
        level: String,
        categoryId: String,
        search: String,
        limit: Int,
        offset: Int
    ): List<ReadingEntity>

    @Query(
        """
        SELECT COUNT(*) FROM reading_passages
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR level = :level)
          AND (:categoryId = '' OR categoryId = :categoryId)
          AND (:search = '' OR title LIKE '%' || :search || '%' OR englishText LIKE '%' || :search || '%')
        """
    )
    suspend fun countPassages(
        userId: String,
        level: String,
        categoryId: String,
        search: String
    ): Int

    @Query("SELECT * FROM reading_passages WHERE userId = :userId AND id = :passageId LIMIT 1")
    suspend fun getPassageById(userId: String, passageId: String): ReadingEntity?

    @Query("SELECT * FROM reading_passages WHERE userId = :userId AND id = :passageId LIMIT 1")
    fun observePassageById(userId: String, passageId: String): Flow<ReadingEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPassages(items: List<ReadingEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPassage(item: ReadingEntity)

    @Query("UPDATE reading_passages SET localAudioPath = :localAudioPath, isOfflineDownloaded = 1, updatedAtMs = :updatedAtMs WHERE userId = :userId AND id = :passageId")
    suspend fun updateLocalAudioPath(userId: String, passageId: String, localAudioPath: String, updatedAtMs: Long)

    @Query("DELETE FROM reading_passages WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)
}

@Dao
interface SentencePatternDao {
    @Query(
        """
        SELECT * FROM sentence_patterns
        WHERE userId = :userId
          AND (:category = '' OR :category = 'All' OR categoryName = :category)
        ORDER BY orderIndex ASC, title ASC
        """
    )
    fun observePatterns(userId: String, category: String = ""): Flow<List<SentencePatternEntity>>

    @Query("SELECT * FROM sentence_patterns WHERE userId = :userId ORDER BY orderIndex ASC, title ASC")
    suspend fun getAllPatterns(userId: String): List<SentencePatternEntity>

    @Query("SELECT * FROM sentence_patterns WHERE userId = :userId AND id = :patternId LIMIT 1")
    suspend fun getPatternById(userId: String, patternId: String): SentencePatternEntity?

    @Query("SELECT * FROM sentence_patterns WHERE userId = :userId AND id = :patternId LIMIT 1")
    fun observePatternById(userId: String, patternId: String): Flow<SentencePatternEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPatterns(items: List<SentencePatternEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPattern(item: SentencePatternEntity)

    @Query("UPDATE sentence_patterns SET isCompleted = :completed, completedAtMs = :completedAtMs, updatedAtMs = :updatedAtMs WHERE userId = :userId AND id = :patternId")
    suspend fun markPatternCompleted(userId: String, patternId: String, completed: Boolean, completedAtMs: Long?, updatedAtMs: Long)

    @Query("DELETE FROM sentence_patterns WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)
}

@Dao
interface LearningProgressDao {
    @Query("SELECT * FROM learning_progress WHERE userId = :userId AND progressKey = :progressKey LIMIT 1")
    suspend fun getByKey(userId: String, progressKey: String): LearningProgressEntity?

    @Query("SELECT * FROM learning_progress WHERE userId = :userId AND progressKey = :progressKey LIMIT 1")
    fun observeByKey(userId: String, progressKey: String): Flow<LearningProgressEntity?>

    @Query("SELECT * FROM learning_progress WHERE userId = :userId AND moduleType = :moduleType ORDER BY updatedAtMs DESC")
    fun observeByModule(userId: String, moduleType: String): Flow<List<LearningProgressEntity>>

    @Query("SELECT * FROM learning_progress WHERE userId = :userId AND moduleType = :moduleType ORDER BY updatedAtMs DESC")
    suspend fun getByModule(userId: String, moduleType: String): List<LearningProgressEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: LearningProgressEntity)

    @Query("DELETE FROM learning_progress WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)
}

@Dao
interface DownloadedContentDao {
    @Query("SELECT * FROM downloaded_content WHERE userId = :userId ORDER BY updatedAtMs DESC")
    fun observeAllForUser(userId: String): Flow<List<DownloadedContentEntity>>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND parentId = :parentId ORDER BY createdAtMs ASC")
    fun observeByParent(userId: String, parentId: String): Flow<List<DownloadedContentEntity>>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND courseId = :courseId ORDER BY createdAtMs ASC")
    fun observeByCourse(userId: String, courseId: String): Flow<List<DownloadedContentEntity>>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND lessonId = :lessonId ORDER BY createdAtMs ASC")
    fun observeByLesson(userId: String, lessonId: String): Flow<List<DownloadedContentEntity>>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND contentId = :contentId LIMIT 1")
    suspend fun getById(userId: String, contentId: String): DownloadedContentEntity?

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND remoteUrl = :remoteUrl AND status = 'COMPLETED' LIMIT 1")
    suspend fun findCompletedByUrl(userId: String, remoteUrl: String): DownloadedContentEntity?

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND courseId = :courseId")
    suspend fun getByCourse(userId: String, courseId: String): List<DownloadedContentEntity>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND moduleId = :moduleId")
    suspend fun getByModule(userId: String, moduleId: String): List<DownloadedContentEntity>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND lessonId = :lessonId")
    suspend fun getByLesson(userId: String, lessonId: String): List<DownloadedContentEntity>

    @Query("SELECT * FROM downloaded_content WHERE userId = :userId AND status = 'COMPLETED'")
    suspend fun getCompletedForUser(userId: String): List<DownloadedContentEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: DownloadedContentEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<DownloadedContentEntity>)

    @Query(
        """
        UPDATE downloaded_content
        SET status = :status,
            progressPercent = :progressPercent,
            downloadedBytes = :downloadedBytes,
            errorMessage = :errorMessage,
            updatedAtMs = :updatedAtMs
        WHERE userId = :userId AND contentId = :contentId
        """
    )
    suspend fun updateProgress(
        userId: String,
        contentId: String,
        status: String,
        progressPercent: Int,
        downloadedBytes: Long,
        errorMessage: String?,
        updatedAtMs: Long
    )

    @Query("DELETE FROM downloaded_content WHERE userId = :userId AND contentId = :contentId")
    suspend fun deleteById(userId: String, contentId: String)

    @Query("DELETE FROM downloaded_content WHERE userId = :userId AND lessonId = :lessonId")
    suspend fun deleteByLesson(userId: String, lessonId: String)

    @Query("DELETE FROM downloaded_content WHERE userId = :userId AND moduleId = :moduleId")
    suspend fun deleteByModule(userId: String, moduleId: String)

    @Query("DELETE FROM downloaded_content WHERE userId = :userId AND courseId = :courseId")
    suspend fun deleteByCourse(userId: String, courseId: String)

    @Query("DELETE FROM downloaded_content WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)
}

@Dao
interface PendingSyncDao {
    @Query(
        """
        SELECT * FROM pending_sync_operations
        WHERE userId = :userId
          AND syncStatus IN ('PENDING', 'FAILED_RETRYABLE')
          AND nextRetryAtMs <= :nowMs
        ORDER BY createdAtMs ASC
        """
    )
    suspend fun getReadyOperations(userId: String, nowMs: Long): List<PendingSyncEntity>

    @Query(
        """
        SELECT * FROM pending_sync_operations
        WHERE syncStatus IN ('PENDING', 'FAILED_RETRYABLE')
          AND nextRetryAtMs <= :nowMs
        ORDER BY createdAtMs ASC
        """
    )
    suspend fun getAllReadyOperations(nowMs: Long): List<PendingSyncEntity>

    @Query("SELECT DISTINCT userId FROM pending_sync_operations WHERE syncStatus IN ('PENDING', 'FAILED_RETRYABLE', 'IN_PROGRESS')")
    suspend fun getUsersWithPendingOperations(): List<String>

    @Query("SELECT COUNT(*) FROM pending_sync_operations WHERE userId = :userId AND syncStatus IN ('PENDING', 'IN_PROGRESS', 'FAILED_RETRYABLE')")
    fun observePendingCount(userId: String): Flow<Int>

    @Query("SELECT COUNT(*) FROM pending_sync_operations WHERE userId = :userId AND syncStatus IN ('PENDING', 'IN_PROGRESS', 'FAILED_RETRYABLE')")
    suspend fun getPendingCount(userId: String): Int

    @Query("SELECT * FROM pending_sync_operations WHERE idempotencyKey = :idempotencyKey AND syncStatus != 'SYNCED' LIMIT 1")
    suspend fun findActiveByIdempotencyKey(idempotencyKey: String): PendingSyncEntity?

    @Query("SELECT * FROM pending_sync_operations WHERE operationId = :operationId LIMIT 1")
    suspend fun getById(operationId: String): PendingSyncEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(operation: PendingSyncEntity)

    @Query("UPDATE pending_sync_operations SET syncStatus = :status, updatedAtMs = :updatedAtMs WHERE operationId = :operationId")
    suspend fun updateStatus(operationId: String, status: String, updatedAtMs: Long)

    @Query(
        """
        UPDATE pending_sync_operations
        SET syncStatus = :status,
            retryCount = :retryCount,
            lastError = :lastError,
            nextRetryAtMs = :nextRetryAtMs,
            updatedAtMs = :updatedAtMs
        WHERE operationId = :operationId
        """
    )
    suspend fun markRetryOrFailed(
        operationId: String,
        status: String,
        retryCount: Int,
        lastError: String?,
        nextRetryAtMs: Long,
        updatedAtMs: Long
    )

    @Query("UPDATE pending_sync_operations SET syncStatus = 'PENDING', updatedAtMs = :nowMs WHERE syncStatus = 'IN_PROGRESS'")
    suspend fun resetStuckInProgress(nowMs: Long)

    @Query("DELETE FROM pending_sync_operations WHERE syncStatus = 'SYNCED' AND updatedAtMs < :olderThanMs")
    suspend fun pruneSynced(olderThanMs: Long)

    @Query("DELETE FROM pending_sync_operations WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)
}
