package com.example.feature.reading

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.example.feature.vocabulary.CsvImportHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.nio.charset.StandardCharsets

object ReadingCsvImportHelper {
    const val MAX_FILE_BYTES = 2_500_000L
    const val DEFAULT_HEADER =
        "title,level,category,englishText,bengaliTranslation,estimatedMinutes,isPublished,vocabulary,questions"

    val SAMPLE_CSV =
        "$DEFAULT_HEADER\n" +
            "\"Morning Walk in the Park\",A1,Daily Life,\"Rina wakes up early every morning. She walks in the green park with her father. Fresh air makes her feel happy and energetic.\",\"রিনা প্রতিদিন সকালে তাড়াতাড়ি ঘুম থেকে ওঠে। সে তার বাবার সাথে সবুজ পার্কে হাঁটে। তাজা বাতাস তাকে আনন্দিত ও প্রাণবন্ত রাখে।\",2,true,\"energetic:প্রাণবন্ত|adjective|Fresh air keeps us energetic.;;park:পার্ক|noun|She walks in the park.\",\"mcq|Who does Rina walk with?|Her friend;Her father;Her teacher|Her father|সে তার বাবার সাথে হাঁটে।;;true_false|Rina wakes up late.||False|রিনা প্রতিদিন সকালে তাড়াতাড়ি ওঠে।\"\n" +
            "\"Smart Study Habits\",A2,Education,\"Reading for fifteen minutes a day builds strong vocabulary. Always highlight new words and try to use them in a sentence. Practice helps you speak with confidence.\",\"প্রতিদিন পনেরো মিনিট পড়লে শব্দভান্ডার সমৃদ্ধ হয়। সবসময় নতুন শব্দ চিহ্নিত করো এবং বাক্যে ব্যবহার করার চেষ্টা করো। অনুশীলন তোমাকে আত্মবিশ্বাসের সাথে কথা বলতে সাহায্য করে।\",3,true,\"confidence:আত্মবিশ্বাস|noun|Practice builds confidence.\",\"mcq|How many minutes of daily reading are suggested?|5;15;45|15|প্রতিদিন পনেরো মিনিট পড়ার পরামর্শ দেওয়া হয়েছে।\""

    fun countDataRows(csvText: String): Int = CsvImportHelper.countDataRows(csvText)

    fun splitIntoChunks(csvText: String, maxRowsPerChunk: Int = 100): List<String> =
        CsvImportHelper.splitIntoChunks(csvText, maxRowsPerChunk = maxRowsPerChunk)

    suspend fun readCsvFromUri(context: Context, uri: Uri): Result<Pair<String, String>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val resolver = context.contentResolver
                var displayName = "reading_passages.csv"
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
                    throw IOException("CSV file must include a header row and at least 1 passage row.")
                }

                displayName to content
            }
        }
}
