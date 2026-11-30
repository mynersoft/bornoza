package com.example.data.local

import com.example.core.network.ApiJson
import com.example.core.network.api.PatternDetailDto
import com.example.core.network.api.PatternSummaryDto
import com.example.core.network.api.ReadingAttemptRecordDto
import com.example.core.network.api.ReadingCategoryDto
import com.example.core.network.api.ReadingDashboardDto
import com.example.core.network.api.ReadingPassageBundleDto
import com.example.core.network.api.ReadingPassageSummaryDto
import com.example.core.network.api.ReadingSettingsDto
import com.example.core.network.api.VocabCategoryDto
import com.example.core.network.api.VocabDashboardDto
import com.example.core.network.api.VocabWordDto
import com.example.data.repository.PatternDetail
import com.example.data.repository.PatternExample
import com.example.data.repository.PatternSummary
import com.example.domain.model.CourseSummary
import com.example.domain.model.LessonContentBlock
import com.example.domain.model.LessonProgressModel
import com.example.domain.model.LessonSummary
import com.example.domain.model.ModuleWithLessons
import com.example.domain.model.ReadingAttemptAnswerResult
import com.example.domain.model.ReadingAttemptRecord
import com.example.domain.model.ReadingCategory
import com.example.domain.model.ReadingDashboardData
import com.example.domain.model.ReadingDashboardStats
import com.example.domain.model.ReadingPassageBundle
import com.example.domain.model.ReadingPassageDetail
import com.example.domain.model.ReadingPassageSummary
import com.example.domain.model.ReadingQuestion
import com.example.domain.model.ReadingQuestionType
import com.example.domain.model.ReadingSentence
import com.example.domain.model.ReadingSettings
import com.example.domain.model.ReadingUserProgress
import com.example.domain.model.ReadingVocabItem
import com.example.domain.model.ReadingWeeklyDay
import com.example.domain.model.TextMatchingSummary
import com.example.domain.model.VocabCategorySummary
import com.example.domain.model.VocabDashboardData
import com.example.domain.model.VocabExample
import com.example.domain.model.VocabRecentActivity
import com.example.domain.model.VocabWord
import com.example.domain.model.VocabWordProgress
import com.example.feature.reading.ReadingSentenceSplitter
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

@Serializable
data class StoredPatternExample(
    val id: String = "",
    val en: String = "",
    val bn: String = "",
    val enAudioUrl: String? = null,
    val enAudioLocalPath: String? = null,
    val bnAudioUrl: String? = null,
    val bnAudioLocalPath: String? = null
)

@Serializable
data class StoredReadingSentence(
    val sentenceId: String = "",
    val order: Int = 0,
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class StoredReadingVocabItem(
    val word: String = "",
    val meaningBn: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val example: String = ""
)

@Serializable
data class StoredReadingQuestion(
    val questionId: String = "",
    val type: String = "mcq",
    val prompt: String = "",
    val options: List<String> = emptyList(),
    val correctAnswer: String = "",
    val explanationBn: String = ""
)

@Serializable
data class StoredVocabExample(
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class StoredVocabCategory(
    val id: String = "",
    val name: String = "",
    val slug: String = "",
    val description: String = "",
    val icon: String = "menu_book",
    val parentId: String? = null,
    val wordCount: Int = 0,
    val totalWordCount: Int = 0,
    val isActive: Boolean = true,
    val subcategories: List<StoredVocabCategory> = emptyList()
)

object OfflineEntityMappers {
    private val json = ApiJson.instance

    /* -------------------- VOCABULARY -------------------- */

    fun VocabWord.toEntity(
        userId: String,
        existing: VocabularyEntity? = null,
        isInDailyList: Boolean = existing?.isInDailyList ?: false,
        dailyListDate: String? = existing?.dailyListDate,
        nowMs: Long = System.currentTimeMillis()
    ): VocabularyEntity {
        val storedExamples = examples.map { StoredVocabExample(it.en, it.bn) }
        return VocabularyEntity(
            userId = userId,
            id = id,
            word = word,
            slug = slug,
            meaning = meaning,
            pronunciation = pronunciation,
            audioUrl = audioUrl,
            localAudioPath = existing?.localAudioPath,
            imageUrl = imageUrl,
            localImagePath = existing?.localImagePath,
            partOfSpeech = partOfSpeech,
            level = level,
            categoryId = categoryId,
            categoryName = categoryName,
            examplesJson = json.encodeToString(storedExamples),
            synonymsJson = json.encodeToString(synonyms),
            antonymsJson = json.encodeToString(antonyms),
            tagsJson = json.encodeToString(tags),
            difficulty = difficulty,
            isPublished = isPublished,
            sortOrder = sortOrder,
            status = progress.status,
            isFavorite = progress.isFavorite,
            isKnown = progress.isKnown,
            correctCount = progress.correctCount,
            wrongCount = progress.wrongCount,
            reviewCount = progress.reviewCount,
            intervalDays = progress.intervalDays,
            easeFactor = progress.easeFactor,
            repetition = progress.repetition,
            lastQuality = progress.lastQuality,
            nextReviewAt = progress.nextReviewAt,
            learnedAt = progress.learnedAt,
            isInDailyList = isInDailyList,
            dailyListDate = dailyListDate,
            updatedAtMs = nowMs
        )
    }

    fun VocabularyEntity.toDomain(): VocabWord {
        val examples = runCatching {
            json.decodeFromString<List<StoredVocabExample>>(examplesJson)
                .map { VocabExample(it.en, it.bn) }
        }.getOrDefault(emptyList())
        val synonyms = runCatching { json.decodeFromString<List<String>>(synonymsJson) }.getOrDefault(emptyList())
        val antonyms = runCatching { json.decodeFromString<List<String>>(antonymsJson) }.getOrDefault(emptyList())
        val tags = runCatching { json.decodeFromString<List<String>>(tagsJson) }.getOrDefault(emptyList())

        val effectiveAudioUrl = localAudioPath?.takeIf { java.io.File(it).exists() } ?: audioUrl
        val effectiveImageUrl = localImagePath?.takeIf { java.io.File(it).exists() } ?: imageUrl

        return VocabWord(
            id = id,
            word = word,
            slug = slug,
            meaning = meaning,
            pronunciation = pronunciation,
            audioUrl = effectiveAudioUrl,
            imageUrl = effectiveImageUrl,
            partOfSpeech = partOfSpeech,
            level = level,
            categoryId = categoryId,
            categoryName = categoryName,
            examples = examples,
            synonyms = synonyms,
            antonyms = antonyms,
            tags = tags,
            difficulty = difficulty,
            isPublished = isPublished,
            sortOrder = sortOrder,
            progress = VocabWordProgress(
                status = status,
                isFavorite = isFavorite,
                correctCount = correctCount,
                wrongCount = wrongCount,
                reviewCount = reviewCount,
                intervalDays = intervalDays,
                easeFactor = easeFactor,
                repetition = repetition,
                lastQuality = lastQuality,
                nextReviewAt = nextReviewAt,
                learnedAt = learnedAt,
                isKnown = isKnown
            )
        )
    }

    fun VocabWordDto.toDomain(): VocabWord = VocabWord(
        id = id,
        word = word,
        slug = slug,
        meaning = meaning,
        pronunciation = pronunciation,
        audioUrl = audioUrl,
        imageUrl = imageUrl,
        partOfSpeech = partOfSpeech,
        level = level,
        categoryId = categoryId,
        categoryName = categoryName,
        examples = examples.map { VocabExample(it.en, it.bn) },
        synonyms = synonyms,
        antonyms = antonyms,
        tags = tags,
        difficulty = difficulty,
        isPublished = isPublished,
        sortOrder = sortOrder,
        progress = progress?.let { p ->
            VocabWordProgress(
                status = p.status,
                isFavorite = p.isFavorite,
                correctCount = p.correctCount,
                wrongCount = p.wrongCount,
                reviewCount = p.reviewCount,
                intervalDays = p.intervalDays,
                easeFactor = p.easeFactor,
                repetition = p.repetition,
                lastQuality = p.lastQuality,
                nextReviewAt = p.nextReviewAt,
                learnedAt = p.learnedAt,
                isKnown = p.isKnown
            )
        } ?: VocabWordProgress(
            status = status?.takeIf { it.isNotBlank() } ?: "new",
            isFavorite = isFavorite ?: false,
            isKnown = status.equals("mastered", ignoreCase = true) || status.equals("known", ignoreCase = true)
        )
    )

    fun VocabCategorySummary.toEntity(userId: String, nowMs: Long = System.currentTimeMillis()): VocabularyCategoryEntity {
        fun toStored(c: VocabCategorySummary): StoredVocabCategory = StoredVocabCategory(
            id = c.id,
            name = c.name,
            slug = c.slug,
            description = c.description,
            icon = c.icon,
            parentId = c.parentId,
            wordCount = c.wordCount,
            totalWordCount = c.totalWordCount,
            isActive = c.isActive,
            subcategories = c.subcategories.map(::toStored)
        )
        return VocabularyCategoryEntity(
            userId = userId,
            id = id,
            name = name,
            slug = slug,
            description = description,
            icon = icon,
            parentId = parentId,
            wordCount = wordCount,
            totalWordCount = totalWordCount,
            isActive = isActive,
            subcategoriesJson = json.encodeToString(subcategories.map(::toStored)),
            updatedAtMs = nowMs
        )
    }

    fun VocabularyCategoryEntity.toDomain(): VocabCategorySummary {
        fun fromStored(s: StoredVocabCategory): VocabCategorySummary = VocabCategorySummary(
            id = s.id,
            name = s.name,
            slug = s.slug,
            description = s.description,
            icon = s.icon,
            parentId = s.parentId,
            wordCount = s.wordCount,
            totalWordCount = s.totalWordCount,
            isActive = s.isActive,
            subcategories = s.subcategories.map(::fromStored)
        )
        val subs = runCatching {
            json.decodeFromString<List<StoredVocabCategory>>(subcategoriesJson).map(::fromStored)
        }.getOrDefault(emptyList())
        return VocabCategorySummary(
            id = id,
            name = name,
            slug = slug,
            description = description,
            icon = icon,
            parentId = parentId,
            wordCount = wordCount,
            totalWordCount = totalWordCount,
            isActive = isActive,
            subcategories = subs
        )
    }

    fun VocabCategoryDto.toDomain(): VocabCategorySummary = VocabCategorySummary(
        id = id,
        name = name,
        slug = slug,
        description = description,
        icon = icon,
        parentId = parentId,
        wordCount = wordCount,
        totalWordCount = totalWordCount,
        isActive = isActive,
        subcategories = subcategories.map { it.toDomain() }
    )

    fun VocabDashboardDto.toDomain(isFromOfflineCache: Boolean = false): VocabDashboardData =
        VocabDashboardData(
            greetingName = greetingName,
            date = date,
            timezone = timezone,
            dailyGoal = dailyGoal,
            newWordsDone = newWordsDone,
            isGoalCompleted = isGoalCompleted,
            reviewedToday = reviewedToday,
            dueReviews = dueReviews,
            totalLearned = totalLearned,
            masteredCount = masteredCount,
            streak = streak,
            categories = categories.map { it.toDomain() },
            recentActivity = recentActivity.map {
                VocabRecentActivity(
                    type = it.type,
                    title = it.title,
                    subtitle = it.subtitle,
                    timestamp = it.timestamp
                )
            },
            isFromOfflineCache = isFromOfflineCache
        )

    /* -------------------- READING -------------------- */

    fun ReadingPassageSummary.toEntity(
        userId: String,
        existing: ReadingEntity? = null,
        nowMs: Long = System.currentTimeMillis()
    ): ReadingEntity {
        return ReadingEntity(
            userId = userId,
            id = id,
            title = title,
            slug = slug,
            level = level,
            categoryId = categoryId,
            categoryName = categoryName,
            estimatedMinutes = estimatedMinutes,
            sentenceCount = sentenceCount,
            vocabCount = vocabCount,
            questionCount = questionCount,
            isPublished = isPublished,
            englishText = existing?.englishText.orEmpty(),
            bengaliTranslation = existing?.bengaliTranslation.orEmpty(),
            sentencesJson = existing?.sentencesJson ?: "[]",
            vocabularyJson = existing?.vocabularyJson ?: "[]",
            questionsJson = existing?.questionsJson ?: "[]",
            attemptsJson = existing?.attemptsJson ?: "[]",
            audioUrl = existing?.audioUrl,
            localAudioPath = existing?.localAudioPath,
            hasFullDetail = existing?.hasFullDetail ?: false,
            status = status,
            lastSentenceIndex = lastSentenceIndex,
            lastSentenceId = existing?.lastSentenceId.orEmpty(),
            readSentenceIdsJson = existing?.readSentenceIdsJson ?: "[]",
            progressPercent = progressPercent,
            totalSeconds = totalSeconds,
            lastReadAt = lastReadAt,
            completedAt = completedAt,
            isOfflineDownloaded = existing?.isOfflineDownloaded ?: false,
            updatedAtMs = nowMs
        )
    }

    fun ReadingPassageBundle.toEntity(
        userId: String,
        existing: ReadingEntity? = null,
        nowMs: Long = System.currentTimeMillis()
    ): ReadingEntity {
        val summary = passage.summary
        val storedSentences = passage.sentences.map {
            StoredReadingSentence(it.sentenceId, it.order, it.en, it.bn)
        }
        val storedVocab = passage.vocabulary.map {
            StoredReadingVocabItem(it.word, it.meaningBn, it.pronunciation, it.partOfSpeech, it.example)
        }
        val storedQuestions = passage.questions.map {
            StoredReadingQuestion(
                questionId = it.questionId,
                type = it.type.wire,
                prompt = it.prompt,
                options = it.options,
                correctAnswer = it.correctAnswer,
                explanationBn = it.explanationBn
            )
        }
        val storedAttempts = attempts.map { att ->
            ReadingAttemptRecordDto(
                id = att.id,
                passageId = att.passageId,
                passageTitle = att.passageTitle,
                level = att.level,
                mode = att.mode,
                scorePercent = att.scorePercent,
                correctCount = att.correctCount,
                totalCount = att.totalCount,
                answers = att.answers.map { ans ->
                    com.example.core.network.api.ReadingAttemptAnswerResultDto(
                        questionId = ans.questionId,
                        userAnswer = ans.userAnswer,
                        isCorrect = ans.isCorrect,
                        correctAnswer = ans.correctAnswer,
                        explanationBn = ans.explanationBn
                    )
                },
                textMatchingSummary = att.textMatchingSummary?.let { tm ->
                    com.example.core.network.api.TextMatchingSummaryDto(
                        matchedWords = tm.matchedWords,
                        missingWords = tm.missingWords,
                        extraWords = tm.extraWords,
                        mismatchedWords = tm.mismatchedWords
                    )
                },
                createdAt = att.createdAt
            )
        }
        val prog = progress
        return ReadingEntity(
            userId = userId,
            id = summary.id,
            title = summary.title,
            slug = summary.slug,
            level = summary.level,
            categoryId = summary.categoryId,
            categoryName = summary.categoryName,
            estimatedMinutes = summary.estimatedMinutes,
            sentenceCount = summary.sentenceCount,
            vocabCount = summary.vocabCount,
            questionCount = summary.questionCount,
            isPublished = summary.isPublished,
            englishText = passage.englishText,
            bengaliTranslation = passage.bengaliTranslation,
            sentencesJson = json.encodeToString(storedSentences),
            vocabularyJson = json.encodeToString(storedVocab),
            questionsJson = json.encodeToString(storedQuestions),
            attemptsJson = json.encodeToString(storedAttempts),
            audioUrl = existing?.audioUrl,
            localAudioPath = existing?.localAudioPath,
            hasFullDetail = true,
            status = prog?.status ?: summary.status,
            lastSentenceIndex = prog?.lastSentenceIndex ?: summary.lastSentenceIndex,
            lastSentenceId = prog?.lastSentenceId ?: existing?.lastSentenceId.orEmpty(),
            readSentenceIdsJson = json.encodeToString(prog?.readSentenceIds ?: emptyList<String>()),
            progressPercent = prog?.progressPercent ?: summary.progressPercent,
            totalSeconds = prog?.totalSeconds ?: summary.totalSeconds,
            lastReadAt = summary.lastReadAt,
            completedAt = summary.completedAt,
            isOfflineDownloaded = existing?.isOfflineDownloaded ?: true,
            updatedAtMs = nowMs
        )
    }

    fun ReadingEntity.toSummaryDomain(): ReadingPassageSummary = ReadingPassageSummary(
        id = id,
        title = title,
        slug = slug,
        level = level,
        categoryId = categoryId,
        categoryName = categoryName,
        estimatedMinutes = estimatedMinutes,
        sentenceCount = sentenceCount,
        vocabCount = vocabCount,
        questionCount = questionCount,
        isPublished = isPublished,
        status = status,
        lastSentenceIndex = lastSentenceIndex,
        progressPercent = progressPercent,
        totalSeconds = totalSeconds,
        lastReadAt = lastReadAt,
        completedAt = completedAt
    )

    fun ReadingEntity.toBundleDomain(): ReadingPassageBundle {
        val summary = toSummaryDomain()
        val parsedSentences = runCatching {
            json.decodeFromString<List<StoredReadingSentence>>(sentencesJson)
                .map { ReadingSentence(it.sentenceId, it.order, it.en, it.bn) }
        }.getOrDefault(emptyList())
            .let { list ->
                val base = if (list.isEmpty() && englishText.isNotBlank()) {
                    ReadingSentenceSplitter.splitEnglishText(englishText)
                } else list
                ReadingSentenceSplitter.alignSentenceTranslations(base, bengaliTranslation)
            }
        val parsedVocab = runCatching {
            json.decodeFromString<List<StoredReadingVocabItem>>(vocabularyJson)
                .map { ReadingVocabItem(it.word, it.meaningBn, it.pronunciation, it.partOfSpeech, it.example) }
        }.getOrDefault(emptyList())
        val parsedQuestions = runCatching {
            json.decodeFromString<List<StoredReadingQuestion>>(questionsJson)
                .map {
                    ReadingQuestion(
                        questionId = it.questionId,
                        type = ReadingQuestionType.fromWire(it.type),
                        prompt = it.prompt,
                        options = it.options,
                        correctAnswer = it.correctAnswer,
                        explanationBn = it.explanationBn
                    )
                }
        }.getOrDefault(emptyList())
        val readIds = runCatching {
            json.decodeFromString<List<String>>(readSentenceIdsJson)
        }.getOrDefault(emptyList())
        val parsedAttempts = runCatching {
            json.decodeFromString<List<ReadingAttemptRecordDto>>(attemptsJson).map { it.toDomain() }
        }.getOrDefault(emptyList())

        return ReadingPassageBundle(
            passage = ReadingPassageDetail(
                summary = summary,
                englishText = englishText,
                bengaliTranslation = bengaliTranslation,
                sentences = parsedSentences,
                vocabulary = parsedVocab,
                questions = parsedQuestions
            ),
            progress = ReadingUserProgress(
                status = status,
                lastSentenceIndex = lastSentenceIndex,
                lastSentenceId = lastSentenceId,
                readSentenceIds = readIds,
                progressPercent = progressPercent,
                totalSeconds = totalSeconds
            ),
            attempts = parsedAttempts
        )
    }

    fun ReadingPassageSummaryDto.toDomain(): ReadingPassageSummary = ReadingPassageSummary(
        id = id,
        title = title,
        slug = slug,
        level = level,
        categoryId = categoryId,
        categoryName = categoryName,
        estimatedMinutes = estimatedMinutes,
        sentenceCount = sentenceCount,
        vocabCount = vocabCount,
        questionCount = questionCount,
        isPublished = isPublished,
        status = status,
        lastSentenceIndex = lastSentenceIndex,
        progressPercent = progressPercent,
        totalSeconds = totalSeconds,
        lastReadAt = lastReadAt,
        completedAt = completedAt
    )

    fun ReadingAttemptRecordDto.toDomain(): ReadingAttemptRecord = ReadingAttemptRecord(
        id = id,
        passageId = passageId,
        passageTitle = passageTitle,
        level = level,
        mode = mode,
        scorePercent = scorePercent,
        correctCount = correctCount,
        totalCount = totalCount,
        answers = answers.map {
            ReadingAttemptAnswerResult(
                questionId = it.questionId,
                userAnswer = it.userAnswer,
                isCorrect = it.isCorrect,
                correctAnswer = it.correctAnswer,
                explanationBn = it.explanationBn
            )
        },
        textMatchingSummary = textMatchingSummary?.let {
            TextMatchingSummary(
                matchedWords = it.matchedWords,
                missingWords = it.missingWords,
                extraWords = it.extraWords,
                mismatchedWords = it.mismatchedWords
            )
        },
        createdAt = createdAt
    )

    fun ReadingCategoryDto.toDomain(): ReadingCategory = ReadingCategory(
        id = id,
        name = name,
        slug = slug,
        description = description,
        icon = icon,
        isActive = isActive,
        passageCount = passageCount
    )

    fun ReadingSettingsDto.toDomain(): ReadingSettings = ReadingSettings(
        preferredLevel = preferredLevel,
        accent = accent,
        voiceName = voiceName,
        defaultSpeed = defaultSpeed,
        showBengali = showBengali,
        dailyGoalMinutes = dailyGoalMinutes,
        reminderEnabled = reminderEnabled,
        reminderTime = reminderTime,
        timezone = timezone
    )

    fun ReadingDashboardDto.toDomain(): ReadingDashboardData = ReadingDashboardData(
        stats = ReadingDashboardStats(
            dailyGoalMinutes = stats.dailyGoalMinutes,
            todayMinutes = stats.todayMinutes,
            completedPassagesCount = stats.completedPassagesCount,
            totalPublishedPassages = stats.totalPublishedPassages,
            streakDays = stats.streakDays,
            longestStreak = stats.longestStreak,
            totalReadingMinutes = stats.totalReadingMinutes
        ),
        continueReading = continueReading?.toDomain(),
        recent = recent.map { it.toDomain() },
        recommended = recommended.map { it.toDomain() },
        history = history.map { it.toDomain() },
        weekRangeLabel = weekRangeLabel,
        weeklyActivity = weeklyActivity.map {
            ReadingWeeklyDay(
                date = it.date,
                dayNumber = it.dayNumber,
                dayShort = it.dayShort,
                isToday = it.isToday,
                minutes = it.minutes,
                completedCount = it.completedCount,
                isActive = it.isActive
            )
        },
        categories = categories.map { it.toDomain() },
        settings = settings.toDomain()
    )

    fun ReadingPassageBundleDto.toDomain(): ReadingPassageBundle {
        val summary = ReadingPassageSummary(
            id = passage.id,
            title = passage.title,
            slug = passage.slug,
            level = passage.level,
            categoryId = passage.categoryId,
            categoryName = passage.categoryName,
            estimatedMinutes = passage.estimatedMinutes,
            sentenceCount = passage.sentenceCount,
            vocabCount = passage.vocabCount,
            questionCount = passage.questionCount,
            isPublished = passage.isPublished,
            status = progress?.status ?: passage.status,
            lastSentenceIndex = progress?.lastSentenceIndex ?: passage.lastSentenceIndex,
            progressPercent = progress?.progressPercent ?: passage.progressPercent,
            totalSeconds = progress?.totalSeconds ?: passage.totalSeconds,
            lastReadAt = passage.lastReadAt,
            completedAt = passage.completedAt
        )
        val rawSentences = passage.sentences.map {
            ReadingSentence(it.sentenceId, it.order, it.en, it.bn)
        }
        val baseSentences = if (rawSentences.isEmpty() && passage.englishText.isNotBlank()) {
            ReadingSentenceSplitter.splitEnglishText(passage.englishText)
        } else {
            rawSentences
        }
        val resolvedSentences = ReadingSentenceSplitter.alignSentenceTranslations(
            baseSentences,
            passage.bengaliTranslation
        )
        return ReadingPassageBundle(
            passage = ReadingPassageDetail(
                summary = summary,
                englishText = passage.englishText,
                bengaliTranslation = passage.bengaliTranslation,
                sentences = resolvedSentences,
                vocabulary = passage.vocabulary.map {
                    ReadingVocabItem(it.word, it.meaningBn, it.pronunciation, it.partOfSpeech, it.example)
                },
                questions = passage.questions.map {
                    ReadingQuestion(
                        questionId = it.questionId,
                        type = ReadingQuestionType.fromWire(it.type),
                        prompt = it.prompt,
                        options = it.options,
                        correctAnswer = it.correctAnswer,
                        explanationBn = it.explanationBn
                    )
                }
            ),
            progress = progress?.let {
                ReadingUserProgress(
                    status = it.status,
                    lastSentenceIndex = it.lastSentenceIndex,
                    lastSentenceId = it.lastSentenceId,
                    readSentenceIds = it.readSentenceIds,
                    progressPercent = it.progressPercent,
                    totalSeconds = it.totalSeconds
                )
            },
            attempts = attempts.map { it.toDomain() }
        )
    }

    /* -------------------- SENTENCE PATTERNS -------------------- */

    fun PatternSummaryDto.toDomain(indexFallback: Int = 0): PatternSummary = PatternSummary(
        id = id.ifBlank { mongoId.orEmpty() },
        title = title,
        meaning = meaning,
        categoryName = categoryName.trim().ifBlank { "All" },
        isPremium = isPremium,
        order = if (order != 0) order else indexFallback,
        sentenceCount = sentenceCount,
        audioTotal = audioTotal,
        audioReady = audioReady,
        titleAudioUrl = titleAudioUrl,
        meaningAudioUrl = meaningAudioUrl
    )

    fun PatternDetailDto.toDomain(fallbackId: String = ""): PatternDetail = PatternDetail(
        id = id.ifBlank { mongoId.orEmpty() }.ifBlank { fallbackId },
        title = title,
        meaning = meaning,
        categoryName = categoryName.trim().ifBlank { "All" },
        explanation = explanation,
        isPremium = isPremium,
        order = order,
        titleAudioUrl = titleAudio?.url,
        meaningAudioUrl = meaningAudio?.url,
        examples = examples.mapIndexed { idx, ex ->
            PatternExample(
                id = ex.id.ifBlank { ex.mongoId.orEmpty() }.ifBlank { "$idx" },
                en = ex.en,
                bn = ex.bn,
                enAudioUrl = ex.enAudio?.url,
                bnAudioUrl = ex.bnAudio?.url
            )
        }
    )

    fun PatternSummary.toEntity(
        userId: String,
        existing: SentencePatternEntity? = null,
        nowMs: Long = System.currentTimeMillis()
    ): SentencePatternEntity = SentencePatternEntity(
        userId = userId,
        id = id,
        title = title,
        meaning = meaning,
        categoryName = categoryName.trim().ifBlank { "All" },
        explanation = existing?.explanation.orEmpty(),
        sentenceStructure = existing?.sentenceStructure.orEmpty(),
        isPremium = isPremium,
        orderIndex = order,
        sentenceCount = sentenceCount,
        audioTotal = audioTotal,
        audioReady = audioReady,
        titleAudioUrl = titleAudioUrl,
        titleAudioLocalPath = existing?.titleAudioLocalPath,
        meaningAudioUrl = meaningAudioUrl,
        meaningAudioLocalPath = existing?.meaningAudioLocalPath,
        examplesJson = existing?.examplesJson ?: "[]",
        exercisesJson = existing?.exercisesJson ?: "[]",
        hasFullDetail = existing?.hasFullDetail ?: false,
        isCompleted = existing?.isCompleted ?: false,
        completedAtMs = existing?.completedAtMs,
        updatedAtMs = nowMs
    )

    fun PatternDetail.toEntity(
        userId: String,
        existing: SentencePatternEntity? = null,
        nowMs: Long = System.currentTimeMillis()
    ): SentencePatternEntity {
        val existingExamples = existing?.let {
            runCatching { json.decodeFromString<List<StoredPatternExample>>(it.examplesJson) }
                .getOrNull()
        }?.associateBy { it.id }.orEmpty()

        val storedExamples = examples.map { ex ->
            val prev = existingExamples[ex.id]
            StoredPatternExample(
                id = ex.id,
                en = ex.en,
                bn = ex.bn,
                enAudioUrl = ex.enAudioUrl,
                enAudioLocalPath = prev?.enAudioLocalPath,
                bnAudioUrl = ex.bnAudioUrl,
                bnAudioLocalPath = prev?.bnAudioLocalPath
            )
        }
        return SentencePatternEntity(
            userId = userId,
            id = id,
            title = title,
            meaning = meaning,
            categoryName = categoryName.trim().ifBlank { "All" },
            explanation = explanation,
            sentenceStructure = existing?.sentenceStructure.orEmpty(),
            isPremium = isPremium,
            orderIndex = order,
            sentenceCount = examples.size,
            audioTotal = existing?.audioTotal ?: 0,
            audioReady = existing?.audioReady ?: 0,
            titleAudioUrl = titleAudioUrl,
            titleAudioLocalPath = existing?.titleAudioLocalPath,
            meaningAudioUrl = meaningAudioUrl,
            meaningAudioLocalPath = existing?.meaningAudioLocalPath,
            examplesJson = json.encodeToString(storedExamples),
            exercisesJson = existing?.exercisesJson ?: "[]",
            hasFullDetail = true,
            isCompleted = existing?.isCompleted ?: false,
            completedAtMs = existing?.completedAtMs,
            updatedAtMs = nowMs
        )
    }

    fun SentencePatternEntity.toSummaryDomain(): PatternSummary {
        val localTitle = titleAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: titleAudioUrl
        val localMeaning = meaningAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: meaningAudioUrl
        return PatternSummary(
            id = id,
            title = title,
            meaning = meaning,
            categoryName = categoryName,
            isPremium = isPremium,
            order = orderIndex,
            sentenceCount = sentenceCount,
            audioTotal = audioTotal,
            audioReady = audioReady,
            titleAudioUrl = localTitle,
            meaningAudioUrl = localMeaning,
            isCompleted = isCompleted
        )
    }

    fun SentencePatternEntity.toDetailDomain(): PatternDetail {
        val parsedExamples = runCatching {
            json.decodeFromString<List<StoredPatternExample>>(examplesJson)
        }.getOrDefault(emptyList()).map { ex ->
            PatternExample(
                id = ex.id,
                en = ex.en,
                bn = ex.bn,
                enAudioUrl = ex.enAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: ex.enAudioUrl,
                bnAudioUrl = ex.bnAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: ex.bnAudioUrl
            )
        }
        val localTitle = titleAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: titleAudioUrl
        val localMeaning = meaningAudioLocalPath?.takeIf { java.io.File(it).exists() } ?: meaningAudioUrl
        return PatternDetail(
            id = id,
            title = title,
            meaning = meaning,
            categoryName = categoryName,
            explanation = explanation,
            isPremium = isPremium,
            order = orderIndex,
            titleAudioUrl = localTitle,
            meaningAudioUrl = localMeaning,
            examples = parsedExamples,
            isCompleted = isCompleted
        )
    }
}
