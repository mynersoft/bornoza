package com.example.feature.admin

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.example.feature.vocabulary.CsvImportHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.nio.charset.StandardCharsets

object PatternCsvImportHelper {
    const val MAX_FILE_BYTES = 2_500_000L
    const val DEFAULT_HEADER =
        "title,meaning,categoryName,level,explanation,isPremium,order,example1En,example1Bn,example2En,example2Bn"

    val SAMPLE_CSV =
        "$DEFAULT_HEADER\n" +
            "\"I would like to + Verb\",\"আমি ... করতে চাই\",\"Daily Conversation\",\"A1\",\"Use this polite structure to say what you want to do.\",\"false\",1,\"I would like to drink a cup of tea.\",\"আমি এক কাপ চা পান করতে চাই।\",\"I would like to improve my English.\",\"আমি আমার ইংরেজি উন্নত করতে চাই।\"\n" +
            "\"Used to + Verb\",\"অতীতে নিয়মিত করতাম\",\"Past Habits\",\"A2\",\"Describes an action or habit that happened regularly in the past.\",\"false\",2,\"He used to live in Dhaka.\",\"সে আগে ঢাকায় থাকত।\",\"We used to play cricket after school.\",\"আমরা স্কুলের পর ক্রিকেট খেলতাম।\""

    fun countDataRows(csvText: String): Int = CsvImportHelper.countDataRows(csvText)

    fun splitIntoChunks(csvText: String, maxRowsPerChunk: Int = 200): List<String> =
        CsvImportHelper.splitIntoChunks(csvText, maxRowsPerChunk = maxRowsPerChunk)

    suspend fun readCsvFromUri(context: Context, uri: Uri): Result<Pair<String, String>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val resolver = context.contentResolver
                var displayName = "patterns.csv"
                var fileSize = -1L
                resolver.query(
                    uri,
                    arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                    null,
                    null,
                    null
                )?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (nameIdx >= 0) {
                            cursor.getString(nameIdx)?.takeIf { it.isNotBlank() }?.let {
                                displayName = it
                            }
                        }
                        val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                        if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                            fileSize = cursor.getLong(sizeIdx)
                        }
                    }
                }

                if (fileSize > MAX_FILE_BYTES) {
                    throw IOException("CSV file is too large (max 2.5 MB).")
                }

                val bytes = resolver.openInputStream(uri)?.use { input ->
                    val data = input.readBytes()
                    if (data.size.toLong() > MAX_FILE_BYTES) {
                        throw IOException("CSV file is too large (max 2.5 MB).")
                    }
                    data
                } ?: throw IOException("Could not open the selected CSV file.")

                val content = CsvImportHelper.stripBom(String(bytes, StandardCharsets.UTF_8)).trim()
                if (content.isBlank()) {
                    throw IOException("Selected CSV file is empty.")
                }
                if (countDataRows(content) == 0) {
                    throw IOException("CSV file must include a header row and at least 1 pattern row.")
                }

                displayName to content
            }
        }
}
