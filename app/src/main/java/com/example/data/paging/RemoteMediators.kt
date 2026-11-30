package com.example.data.paging

import androidx.paging.ExperimentalPagingApi
import androidx.paging.LoadType
import androidx.paging.PagingState
import androidx.paging.RemoteMediator
import androidx.room.withTransaction
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.CourseApi
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.VocabularyApi
import com.example.data.local.CachedCourseEntity
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.OfflineEntityMappers.toDomain
import com.example.data.local.OfflineEntityMappers.toEntity
import com.example.data.local.ReadingEntity
import com.example.data.local.VocabularyEntity
import com.example.domain.model.CourseLevel
import com.example.domain.model.EnrollmentStatus
import kotlinx.coroutines.CancellationException

@OptIn(ExperimentalPagingApi::class)
class VocabularyRemoteMediator(
    private val userId: String,
    private val level: String,
    private val categoryId: String,
    private val search: String,
    private val database: CourseOfflineDatabase,
    private val vocabularyApi: VocabularyApi
) : RemoteMediator<Int, VocabularyEntity>() {

    private var nextPage = 1
    private var totalPages = 1

    override suspend fun initialize(): InitializeAction = InitializeAction.LAUNCH_INITIAL_REFRESH

    override suspend fun load(
        loadType: LoadType,
        state: PagingState<Int, VocabularyEntity>
    ): MediatorResult {
        return try {
            val page = when (loadType) {
                LoadType.REFRESH -> 1
                LoadType.PREPEND -> return MediatorResult.Success(endOfPaginationReached = true)
                LoadType.APPEND -> {
                    if (nextPage > totalPages) {
                        return MediatorResult.Success(endOfPaginationReached = true)
                    }
                    nextPage
                }
            }

            val res = BackendResponseUnwrapper.unwrapEnvelope(
                vocabularyApi.getWords(
                    page = page,
                    limit = state.config.pageSize.coerceIn(10, 50),
                    level = level.takeIf { it.isNotBlank() && !it.equals("ALL", ignoreCase = true) },
                    categoryId = categoryId.takeIf { it.isNotBlank() },
                    search = search.takeIf { it.isNotBlank() }
                )
            )
            totalPages = res.totalPages.coerceAtLeast(1)
            nextPage = page + 1
            val nowMs = System.currentTimeMillis()
            val vocabDao = database.vocabularyDao()

            database.withTransaction {
                val entities = res.items.map { dto ->
                    val domain = dto.toDomain()
                    val existing = vocabDao.getWordById(userId, domain.id)
                    domain.toEntity(userId = userId, existing = existing, nowMs = nowMs)
                }
                if (entities.isNotEmpty()) {
                    vocabDao.upsertWords(entities)
                }
            }

            MediatorResult.Success(endOfPaginationReached = page >= totalPages || res.items.isEmpty())
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            // Keep existing cached Room items when offline or server is unreachable
            val cachedCount = database.vocabularyDao().countWords(
                userId = userId,
                level = level,
                topic = categoryId,
                favoritesOnly = 0,
                search = search
            )
            if (cachedCount > 0) {
                MediatorResult.Success(endOfPaginationReached = true)
            } else {
                MediatorResult.Error(t)
            }
        }
    }
}

@OptIn(ExperimentalPagingApi::class)
class ReadingRemoteMediator(
    private val userId: String,
    private val level: String,
    private val categoryId: String,
    private val search: String,
    private val database: CourseOfflineDatabase,
    private val readingApi: ReadingApi
) : RemoteMediator<Int, ReadingEntity>() {

    private var nextPage = 1
    private var totalPages = 1

    override suspend fun initialize(): InitializeAction = InitializeAction.LAUNCH_INITIAL_REFRESH

    override suspend fun load(
        loadType: LoadType,
        state: PagingState<Int, ReadingEntity>
    ): MediatorResult {
        return try {
            val page = when (loadType) {
                LoadType.REFRESH -> 1
                LoadType.PREPEND -> return MediatorResult.Success(endOfPaginationReached = true)
                LoadType.APPEND -> {
                    if (nextPage > totalPages) {
                        return MediatorResult.Success(endOfPaginationReached = true)
                    }
                    nextPage
                }
            }

            val res = BackendResponseUnwrapper.unwrapEnvelope(
                readingApi.getPassages(
                    page = page,
                    limit = state.config.pageSize.coerceIn(10, 40),
                    level = level.takeIf { it.isNotBlank() && !it.equals("ALL", ignoreCase = true) },
                    categoryId = categoryId.takeIf { it.isNotBlank() },
                    search = search.takeIf { it.isNotBlank() }
                )
            )
            totalPages = res.totalPages.coerceAtLeast(1)
            nextPage = page + 1
            val nowMs = System.currentTimeMillis()
            val readingDao = database.readingDao()

            database.withTransaction {
                val entities = res.items.map { dto ->
                    val domain = dto.toDomain()
                    val existing = readingDao.getPassageById(userId, domain.id)
                    domain.toEntity(userId = userId, existing = existing, nowMs = nowMs)
                }
                if (entities.isNotEmpty()) {
                    readingDao.upsertPassages(entities)
                }
            }

            MediatorResult.Success(endOfPaginationReached = page >= totalPages || res.items.isEmpty())
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            val cachedCount = database.readingDao().countPassages(
                userId = userId,
                level = level,
                categoryId = categoryId,
                search = search
            )
            if (cachedCount > 0) {
                MediatorResult.Success(endOfPaginationReached = true)
            } else {
                MediatorResult.Error(t)
            }
        }
    }
}

@OptIn(ExperimentalPagingApi::class)
class CourseRemoteMediator(
    private val userId: String,
    private val level: String,
    private val category: String,
    private val search: String,
    private val database: CourseOfflineDatabase,
    private val courseApi: CourseApi
) : RemoteMediator<Int, CachedCourseEntity>() {

    private var nextPage = 1
    private var totalPages = 1

    override suspend fun initialize(): InitializeAction = InitializeAction.LAUNCH_INITIAL_REFRESH

    override suspend fun load(
        loadType: LoadType,
        state: PagingState<Int, CachedCourseEntity>
    ): MediatorResult {
        return try {
            val page = when (loadType) {
                LoadType.REFRESH -> 1
                LoadType.PREPEND -> return MediatorResult.Success(endOfPaginationReached = true)
                LoadType.APPEND -> {
                    if (nextPage > totalPages) {
                        return MediatorResult.Success(endOfPaginationReached = true)
                    }
                    nextPage
                }
            }

            val res = BackendResponseUnwrapper.unwrapEnvelope(
                courseApi.getCourses(
                    page = page,
                    limit = state.config.pageSize.coerceIn(10, 40),
                    level = level.ifBlank { "ALL" },
                    category = category.takeIf { it.isNotBlank() },
                    search = search.takeIf { it.isNotBlank() }
                )
            )
            totalPages = res.pagination.totalPages.coerceAtLeast(1)
            nextPage = page + 1
            val nowMs = System.currentTimeMillis()
            val courseDao = database.courseDao()

            database.withTransaction {
                val existingMap = courseDao.getCourses(userId).associateBy { it.courseId }
                val entities = res.courses.map { c ->
                    CachedCourseEntity(
                        userId = userId,
                        courseId = c.id,
                        title = c.title,
                        slug = c.slug,
                        subtitle = c.subtitle,
                        description = c.description,
                        thumbnailUrl = c.thumbnailUrl,
                        thumbnailPublicId = c.thumbnailPublicId,
                        level = CourseLevel.fromApi(c.level).apiValue,
                        category = c.category,
                        durationDays = c.durationDays,
                        isPremium = c.isPremium,
                        price = c.price,
                        isPublished = c.isPublished,
                        totalModules = c.totalModules,
                        totalLessons = c.totalLessons,
                        completedLessons = c.completedLessons,
                        completionPercentage = c.completionPercentage,
                        enrollmentStatus = EnrollmentStatus.fromApi(c.enrollmentStatus).apiValue,
                        continueLessonId = c.continueLessonId,
                        hasAccess = c.hasAccess,
                        isPurchased = c.isPurchased,
                        isOfflineAvailable = existingMap[c.id]?.isOfflineAvailable == true,
                        updatedAt = c.updatedAt,
                        cachedAtMs = nowMs
                    )
                }
                if (entities.isNotEmpty()) {
                    courseDao.upsertCourses(entities)
                }
            }

            MediatorResult.Success(endOfPaginationReached = page >= totalPages || res.courses.isEmpty())
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            val cached = database.courseDao().getCourses(userId)
            if (cached.isNotEmpty()) {
                MediatorResult.Success(endOfPaginationReached = true)
            } else {
                MediatorResult.Error(t)
            }
        }
    }
}
