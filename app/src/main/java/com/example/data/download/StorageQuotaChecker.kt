package com.example.data.download

import android.content.Context
import android.os.StatFs
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

data class StorageQuotaCheckResult(
    val hasEnoughSpace: Boolean,
    val availableBytes: Long,
    val requiredBytesWithBuffer: Long
)

@Singleton
open class StorageQuotaChecker @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private var overrideAvailableBytesProvider: ((File) -> Long)? = null
    private var safetyBufferBytes: Long = DEFAULT_SAFETY_BUFFER_BYTES

    constructor(
        context: Context,
        safetyBufferBytes: Long = DEFAULT_SAFETY_BUFFER_BYTES,
        availableBytesProvider: ((File) -> Long)? = null
    ) : this(context) {
        this.safetyBufferBytes = safetyBufferBytes.coerceAtLeast(0L)
        this.overrideAvailableBytesProvider = availableBytesProvider
    }

    open fun getAvailableBytes(targetDir: File): Long {
        if (!targetDir.exists()) {
            targetDir.mkdirs()
        }
        overrideAvailableBytesProvider?.let { provider ->
            return provider(targetDir).coerceAtLeast(0L)
        }
        val statFsBytes = runCatching {
            val stat = StatFs(targetDir.absolutePath)
            stat.availableBlocksLong * stat.blockSizeLong
        }.getOrDefault(0L)
        return if (statFsBytes > 0L) statFsBytes else targetDir.usableSpace.coerceAtLeast(0L)
    }

    fun checkSpace(
        targetDir: File = context.applicationContext.filesDir,
        expectedFileBytes: Long = 0L
    ): StorageQuotaCheckResult {
        val available = getAvailableBytes(targetDir)
        val required = expectedFileBytes.coerceAtLeast(0L) + safetyBufferBytes
        return StorageQuotaCheckResult(
            hasEnoughSpace = available >= required,
            availableBytes = available,
            requiredBytesWithBuffer = required
        )
    }

    companion object {
        const val DEFAULT_SAFETY_BUFFER_BYTES = 50L * 1024L * 1024L
    }
}
