package com.example.data.local.di

import android.content.Context
import com.example.data.local.CourseOfflineDao
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadedContentDao
import com.example.data.local.LearningProgressDao
import com.example.data.local.PendingSyncDao
import com.example.data.local.ReadingDao
import com.example.data.local.SentencePatternDao
import com.example.data.local.VocabularyDao
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun provideOfflineDatabase(@ApplicationContext context: Context): CourseOfflineDatabase =
        CourseOfflineDatabase.getInstance(context)

    @Provides
    fun provideCourseDao(db: CourseOfflineDatabase): CourseOfflineDao = db.courseDao()

    @Provides
    fun provideVocabularyDao(db: CourseOfflineDatabase): VocabularyDao = db.vocabularyDao()

    @Provides
    fun provideReadingDao(db: CourseOfflineDatabase): ReadingDao = db.readingDao()

    @Provides
    fun provideSentencePatternDao(db: CourseOfflineDatabase): SentencePatternDao = db.sentencePatternDao()

    @Provides
    fun provideLearningProgressDao(db: CourseOfflineDatabase): LearningProgressDao = db.learningProgressDao()

    @Provides
    fun provideDownloadedContentDao(db: CourseOfflineDatabase): DownloadedContentDao = db.downloadedContentDao()

    @Provides
    fun providePendingSyncDao(db: CourseOfflineDatabase): PendingSyncDao = db.pendingSyncDao()
}
