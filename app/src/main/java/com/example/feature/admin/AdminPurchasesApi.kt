package com.example.feature.admin

import androidx.compose.runtime.Immutable
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

@Immutable
data class AdminPurchaseItem(
    val purchaseId: String,
    val tranId: String,
    val userId: String = "",
    val userObjectId: String = "",
    val studentName: String = "Student",
    val studentEmail: String = "",
    val studentPhotoUrl: String? = null,
    val courseId: String = "",
    val courseTitle: String = "Course",
    val courseLevel: String = "",
    val coursePrice: Double = 0.0,
    val gateway: String = "sslcommerz",
    val status: String = "pending",
    val amount: Double = 0.0,
    val storeAmount: Double = 0.0,
    val currency: String = "BDT",
    val cardType: String = "",
    val cardIssuer: String = "",
    val bankTranId: String = "",
    val valId: String = "",
    val failureReason: String = "",
    val adminNote: String = "",
    val paidAt: String? = null,
    val validatedAt: String? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Immutable
data class AdminPurchaseTopCourse(
    val courseId: String,
    val courseTitle: String,
    val salesCount: Int = 0,
    val revenue: Double = 0.0
)

@Immutable
data class AdminPurchaseSummary(
    val totalRevenue: Double = 0.0,
    val monthRevenue: Double = 0.0,
    val todayRevenue: Double = 0.0,
    val totalOrders: Int = 0,
    val paidCount: Int = 0,
    val pendingCount: Int = 0,
    val failedCount: Int = 0,
    val cancelledCount: Int = 0,
    val currency: String = "BDT",
    val topCourses: List<AdminPurchaseTopCourse> = emptyList()
)

@Immutable
data class AdminPurchaseCourseOption(
    val id: String,
    val title: String,
    val price: Double = 0.0,
    val isPremium: Boolean = false,
    val isPublished: Boolean = false,
    val level: String = "Beginner"
)

@Immutable
data class AdminPurchasesPage(
    val items: List<AdminPurchaseItem> = emptyList(),
    val page: Int = 1,
    val limit: Int = 20,
    val total: Int = 0,
    val totalPages: Int = 1,
    val summary: AdminPurchaseSummary = AdminPurchaseSummary(),
    val courses: List<AdminPurchaseCourseOption> = emptyList()
)

@Immutable
data class AdminPurchaseMutationResult(
    val purchase: AdminPurchaseItem,
    val message: String
)

object AdminPurchasesApi {

    suspend fun listPurchases(
        page: Int = 1,
        limit: Int = 20,
        search: String = "",
        status: String = "all",
        courseId: String = ""
    ): Result<AdminPurchasesPage> = safeCall {
        val query = buildString {
            append("?page=").append(page)
            append("&limit=").append(limit)
            if (search.isNotBlank()) append("&search=").append(urlEnc(search.trim()))
            if (status != "all") append("&status=").append(urlEnc(status))
            if (courseId.isNotBlank()) append("&courseId=").append(urlEnc(courseId.trim()))
        }
        val data = requestJson("GET", "/api/v1/admin/purchases$query")
        parsePurchasesPageJson(data)
    }

    suspend fun updatePurchaseStatus(
        purchaseId: String,
        action: String,
        note: String = "",
        bankTranId: String = ""
    ): Result<AdminPurchaseMutationResult> = safeCall {
        val body = JSONObject()
            .put("action", action)
            .put("note", note.trim())
            .put("bankTranId", bankTranId.trim())
        val data = requestJson("PATCH", "/api/v1/admin/purchases/$purchaseId", body)
        AdminPurchaseMutationResult(
            purchase = parsePurchaseItemJson(data.getJSONObject("purchase")),
            message = data.optString("message", "Order updated.")
        )
    }

    suspend fun createManualPurchase(
        studentEmailOrId: String,
        courseId: String,
        amount: Double?,
        paymentMethod: String,
        note: String
    ): Result<AdminPurchaseMutationResult> = safeCall {
        val body = JSONObject()
            .put("studentEmail", studentEmailOrId.trim())
            .put("courseId", courseId.trim())
            .put("paymentMethod", paymentMethod.trim())
            .put("note", note.trim())
        if (amount != null) {
            body.put("amount", amount)
        }
        val data = requestJson("POST", "/api/v1/admin/purchases", body)
        AdminPurchaseMutationResult(
            purchase = parsePurchaseItemJson(data.getJSONObject("purchase")),
            message = data.optString("message", "Course access unlocked.")
        )
    }

    fun parsePurchasesPageJson(data: JSONObject): AdminPurchasesPage {
        val itemsArr = data.optJSONArray("items") ?: JSONArray()
        val summaryObj = data.optJSONObject("summary") ?: JSONObject()
        val coursesArr = data.optJSONArray("courses") ?: JSONArray()

        return AdminPurchasesPage(
            items = List(itemsArr.length()) { i -> parsePurchaseItemJson(itemsArr.getJSONObject(i)) },
            page = data.optInt("page", 1),
            limit = data.optInt("limit", 20),
            total = data.optInt("total", 0),
            totalPages = data.optInt("totalPages", 1).coerceAtLeast(1),
            summary = parsePurchaseSummaryJson(summaryObj),
            courses = List(coursesArr.length()) { i ->
                val c = coursesArr.getJSONObject(i)
                AdminPurchaseCourseOption(
                    id = c.optString("id"),
                    title = c.optString("title", "Course"),
                    price = c.optDouble("price", 0.0),
                    isPremium = c.optBoolean("isPremium", false),
                    isPublished = c.optBoolean("isPublished", false),
                    level = c.optString("level", "Beginner")
                )
            }
        )
    }

    fun parsePurchaseSummaryJson(summaryObj: JSONObject): AdminPurchaseSummary {
        val topArr = summaryObj.optJSONArray("topCourses") ?: JSONArray()
        return AdminPurchaseSummary(
            totalRevenue = summaryObj.optDouble("totalRevenue", 0.0),
            monthRevenue = summaryObj.optDouble("monthRevenue", 0.0),
            todayRevenue = summaryObj.optDouble("todayRevenue", 0.0),
            totalOrders = summaryObj.optInt("totalOrders", 0),
            paidCount = summaryObj.optInt("paidCount", 0),
            pendingCount = summaryObj.optInt("pendingCount", 0),
            failedCount = summaryObj.optInt("failedCount", 0),
            cancelledCount = summaryObj.optInt("cancelledCount", 0),
            currency = summaryObj.optString("currency", "BDT"),
            topCourses = List(topArr.length()) { i ->
                val tc = topArr.getJSONObject(i)
                AdminPurchaseTopCourse(
                    courseId = tc.optString("courseId"),
                    courseTitle = tc.optString("courseTitle", "Course"),
                    salesCount = tc.optInt("salesCount", 0),
                    revenue = tc.optDouble("revenue", 0.0)
                )
            }
        )
    }

    fun parsePurchaseItemJson(o: JSONObject): AdminPurchaseItem = AdminPurchaseItem(
        purchaseId = o.optString("purchaseId"),
        tranId = o.optString("tranId"),
        userId = o.optString("userId"),
        userObjectId = o.optString("userObjectId"),
        studentName = o.optString("studentName", "Student"),
        studentEmail = o.optString("studentEmail"),
        studentPhotoUrl = o.optStringOrNull("studentPhotoUrl"),
        courseId = o.optString("courseId"),
        courseTitle = o.optString("courseTitle", "Course"),
        courseLevel = o.optString("courseLevel"),
        coursePrice = o.optDouble("coursePrice", 0.0),
        gateway = o.optString("gateway", "sslcommerz"),
        status = o.optString("status", "pending"),
        amount = o.optDouble("amount", 0.0),
        storeAmount = o.optDouble("storeAmount", 0.0),
        currency = o.optString("currency", "BDT"),
        cardType = o.optString("cardType"),
        cardIssuer = o.optString("cardIssuer"),
        bankTranId = o.optString("bankTranId"),
        valId = o.optString("valId"),
        failureReason = o.optString("failureReason"),
        adminNote = o.optString("adminNote"),
        paidAt = o.optStringOrNull("paidAt"),
        validatedAt = o.optStringOrNull("validatedAt"),
        createdAt = o.optStringOrNull("createdAt"),
        updatedAt = o.optStringOrNull("updatedAt")
    )

    private suspend inline fun <T> safeCall(crossinline block: suspend () -> T): Result<T> =
        withContext(Dispatchers.IO) {
            try {
                Result.success(block())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    private suspend fun requestJson(
        method: String,
        path: String,
        body: JSONObject? = null
    ): JSONObject = NetworkClient.executeAuthorizedJson(
        method = method,
        path = path,
        body = body,
        client = NetworkClient.admin,
        notFoundHint = "Course Purchases Admin API not found on server (404). Deploy latest backend."
    )

    private fun JSONObject.optStringOrNull(key: String): String? {
        if (isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() && it != "null" }
    }

    private fun urlEnc(value: String): String = URLEncoder.encode(value, "UTF-8")
}
