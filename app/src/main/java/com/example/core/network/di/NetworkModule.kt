package com.example.core.network.di

import android.content.Context
import com.example.core.network.ApiJson
import com.example.core.network.BackendUrlConfig
import com.example.core.network.api.CommunityApi
import com.example.core.network.api.CourseApi
import com.example.core.network.api.DailyPlanApi
import com.example.core.network.api.NotificationApi
import com.example.core.network.api.PatternApi
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.StudentApi
import com.example.core.network.api.VocabularyApi
import com.example.core.network.api.WritingAssistantApi
import com.example.core.network.interceptors.AuthHeaderInterceptor
import com.example.core.network.interceptors.DebugRedactedLogging
import com.example.core.network.interceptors.ExponentialBackoffRetryInterceptor
import com.example.core.network.interceptors.FirebaseAuthTokenProvider
import com.example.core.network.interceptors.FirebaseTokenProvider
import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.Cache
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Qualifier
import javax.inject.Singleton

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class StandardOkHttpClient

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class DownloadOkHttpClient

@Module
@InstallIn(SingletonComponent::class)
abstract class NetworkBindingsModule {
    @Binds
    @Singleton
    abstract fun bindFirebaseTokenProvider(
        impl: FirebaseAuthTokenProvider
    ): FirebaseTokenProvider
}

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    private const val HTTP_CACHE_SIZE_BYTES = 25L * 1024L * 1024L

    @Provides
    @Singleton
    fun provideJson(): Json = ApiJson.instance

    @Provides
    @Singleton
    fun provideHttpCache(@ApplicationContext context: Context): Cache {
        val dir = File(context.cacheDir, "http_api_cache")
        return Cache(dir, HTTP_CACHE_SIZE_BYTES)
    }

    @Provides
    @Singleton
    @StandardOkHttpClient
    fun provideStandardOkHttpClient(
        httpCache: Cache,
        authHeaderInterceptor: AuthHeaderInterceptor
    ): OkHttpClient {
        val dispatcher = Dispatcher().apply {
            maxRequests = 64
            maxRequestsPerHost = 16
        }
        return OkHttpClient.Builder()
            .dispatcher(dispatcher)
            .connectionPool(ConnectionPool(10, 5, TimeUnit.MINUTES))
            .cache(httpCache)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .callTimeout(45, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(authHeaderInterceptor)
            .addInterceptor(ExponentialBackoffRetryInterceptor())
            .addInterceptor(DebugRedactedLogging.create())
            .build()
    }

    @Provides
    @Singleton
    @DownloadOkHttpClient
    fun provideDownloadOkHttpClient(
        authHeaderInterceptor: AuthHeaderInterceptor
    ): OkHttpClient {
        return OkHttpClient.Builder()
            .connectionPool(ConnectionPool(6, 5, TimeUnit.MINUTES))
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .callTimeout(10, TimeUnit.MINUTES)
            .retryOnConnectionFailure(true)
            .addInterceptor(authHeaderInterceptor)
            .addInterceptor(DebugRedactedLogging.create())
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(
        @StandardOkHttpClient client: OkHttpClient,
        json: Json
    ): Retrofit {
        val rawBase = BackendUrlConfig.baseUrl()
        val safeBase = "$rawBase/"
        return Retrofit.Builder()
            .baseUrl(safeBase)
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json; charset=UTF-8".toMediaType()))
            .build()
    }

    @Provides
    @Singleton
    fun provideVocabularyApi(retrofit: Retrofit): VocabularyApi =
        retrofit.create(VocabularyApi::class.java)

    @Provides
    @Singleton
    fun provideReadingApi(retrofit: Retrofit): ReadingApi =
        retrofit.create(ReadingApi::class.java)

    @Provides
    @Singleton
    fun providePatternApi(retrofit: Retrofit): PatternApi =
        retrofit.create(PatternApi::class.java)

    @Provides
    @Singleton
    fun provideCourseApi(retrofit: Retrofit): CourseApi =
        retrofit.create(CourseApi::class.java)

    @Provides
    @Singleton
    fun provideStudentApi(retrofit: Retrofit): StudentApi =
        retrofit.create(StudentApi::class.java)

    @Provides
    @Singleton
    fun provideCommunityApi(retrofit: Retrofit): CommunityApi =
        retrofit.create(CommunityApi::class.java)

    @Provides
    @Singleton
    fun provideWritingAssistantApi(retrofit: Retrofit): WritingAssistantApi =
        retrofit.create(WritingAssistantApi::class.java)

    @Provides
    @Singleton
    fun provideDailyPlanApi(retrofit: Retrofit): DailyPlanApi =
        retrofit.create(DailyPlanApi::class.java)

    @Provides
    @Singleton
    fun provideNotificationApi(retrofit: Retrofit): NotificationApi =
        retrofit.create(NotificationApi::class.java)
}
