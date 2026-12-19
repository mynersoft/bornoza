package com.example.feature.admin

import androidx.compose.runtime.Immutable
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

@Immutable
data class AdminDauTrendPoint(
    val date: String,
    val dayShort: String,
    val isToday: Boolean,
    val activeUsers: Int
)

@Immutable
data class AdminDashboardStudentsMetrics(
    val totalRegistered: Int = 0,
    val activeAccounts: Int = 0,
    val activeLast7Days: Int = 0,
    val dailyActiveUsers: Int = 0,
    val dauPercentOfActive: Int = 0,
    val newToday: Int = 0,
    val newLast7Days: Int = 0,
    val suspended: Int = 0,
    val deactivated: Int = 0,
    val dailyActiveTrend: List<AdminDauTrendPoint> = emptyList()
)

@Immutable
data class AdminCourseModuleCompletion(
    val key: String,
    val title: String,
    val percent: Int,
    val completions: Int,
    val mastered: Int,
    val activeLearners: Int,
    val catalogCount: Int,
    val summary: String
)

@Immutable
data class AdminDashboardCourseCompletion(
    val overallPercent: Int = 0,
    val publishedWords: Int = 0,
    val publishedPatterns: Int = 0,
    val publishedPassages: Int = 0,
    val vocabQuizAttempts: Int = 0,
    val readingQuizAttempts: Int = 0,
    val avgReadingQuizScore: Int = 0,
    val modules: List<AdminCourseModuleCompletion> = emptyList()
)

@Immutable
data class AdminSubscriptionBucket(
    val key: String,
    val label: String,
    val count: Int,
    val percent: Int
)

@Immutable
data class AdminDashboardSubscriptions(
    val totalStudents: Int = 0,
    val paidActiveCount: Int = 0,
    val trialCount: Int = 0,
    val freeCount: Int = 0,
    val expiredCount: Int = 0,
    val cancelledCount: Int = 0,
    val premiumOrTrialCount: Int = 0,
    val paidConversionPercent: Int = 0,
    val expiringSoonCount: Int = 0,
    val byStatus: List<AdminSubscriptionBucket> = emptyList(),
    val byPlan: List<AdminSubscriptionBucket> = emptyList()
)

@Immutable
data class AdminHealthCheckItem(
    val key: String,
    val label: String,
    val status: String, // "healthy" | "degraded" | "issue"
    val detail: String
)

@Immutable
data class AdminDashboardSystemHealth(
    val status: String = "healthy",
    val summaryLabel: String = "Checking...",
    val uptimeSeconds: Long = 0L,
    val uptimeLabel: String = "0s",
    val memoryUsedMb: Int = 0,
    val memoryRssMb: Int = 0,
    val dbLatencyMs: Int? = null,
    val fcmEnabledStudents: Int = 0,
    val checks: List<AdminHealthCheckItem> = emptyList()
)

@Immutable
data class AdminDashboardRecentPurchase(
    val purchaseId: String = "",
    val tranId: String = "",
    val courseTitle: String = "",
    val studentName: String = "Student",
    val status: String = "pending",
    val amount: Double = 0.0,
    val currency: String = "BDT",
    val gateway: String = "sslcommerz",
    val cardIssuer: String = "",
    val paidAt: String? = null,
    val createdAt: String? = null
)

@Immutable
data class AdminDashboardPurchases(
    val totalRevenue: Double = 0.0,
    val monthRevenue: Double = 0.0,
    val todayRevenue: Double = 0.0,
    val totalOrders: Int = 0,
    val paidCount: Int = 0,
    val pendingCount: Int = 0,
    val failedCount: Int = 0,
    val cancelledCount: Int = 0,
    val currency: String = "BDT",
    val recentPurchases: List<AdminDashboardRecentPurchase> = emptyList()
)

@Immutable
data class AdminDashboardOverview(
    val generatedAt: String = "",
    val students: AdminDashboardStudentsMetrics = AdminDashboardStudentsMetrics(),
    val courseCompletion: AdminDashboardCourseCompletion = AdminDashboardCourseCompletion(),
    val subscriptions: AdminDashboardSubscriptions = AdminDashboardSubscriptions(),
    val purchases: AdminDashboardPurchases = AdminDashboardPurchases(),
    val systemHealth: AdminDashboardSystemHealth = AdminDashboardSystemHealth()
)

object AdminDashboardApi {

    suspend fun fetchDashboard(): Result<AdminDashboardOverview> =
        withContext(Dispatchers.IO) {
            try {
                val data = NetworkClient.executeAuthorizedJson(
                    method = "GET",
                    path = "/api/v1/admin/dashboard",
                    client = NetworkClient.admin,
                    notFoundHint = "Admin Dashboard API not found on server (404). Deploy latest backend."
                )
                Result.success(parseDashboard(data))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun fetchAdsEnabled(): Result<Boolean> =
        withContext(Dispatchers.IO) {
            try {
                val data = NetworkClient.executeAuthorizedJson(
                    method = "GET",
                    path = "/api/v1/admin/settings",
                    client = NetworkClient.admin,
                    notFoundHint = "Admin Settings API not found on server (404)."
                )
                val settings = data.optJSONObject("settings") ?: data
                val features = settings.optJSONObject("features")
                val enabled = features?.optBoolean("adsEnabled", true) ?: true
                Result.success(enabled)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun updateAdsEnabled(enabled: Boolean): Result<Boolean> =
        withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().put(
                    "features",
                    JSONObject().put("adsEnabled", enabled)
                )
                val data = NetworkClient.executeAuthorizedJson(
                    method = "PATCH",
                    path = "/api/v1/admin/settings",
                    body = payload,
                    client = NetworkClient.admin,
                    notFoundHint = "Admin Settings API not found on server (404)."
                )
                val settings = data.optJSONObject("settings") ?: data
                val features = settings.optJSONObject("features")
                val saved = features?.optBoolean("adsEnabled", enabled) ?: enabled
                Result.success(saved)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun fetchSubscriptionConfig(): Result<com.example.feature.subscription.AdminSubscriptionFeeConfig> =
        withContext(Dispatchers.IO) {
            try {
                val data = NetworkClient.executeAuthorizedJson(
                    method = "GET",
                    path = "/api/v1/admin/settings",
                    client = NetworkClient.admin,
                    notFoundHint = "Admin Settings API not found on server (404)."
                )
                val settings = data.optJSONObject("settings") ?: data
                Result.success(parseSubscriptionConfig(settings.optJSONObject("subscriptionConfig")))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun updateSubscriptionConfig(
        config: com.example.feature.subscription.AdminSubscriptionFeeConfig
    ): Result<com.example.feature.subscription.AdminSubscriptionFeeConfig> =
        withContext(Dispatchers.IO) {
            try {
                val plansJson = JSONObject()
                config.plans.forEach { plan ->
                    plansJson.put(
                        plan.id,
                        JSONObject()
                            .put("enabled", plan.enabled)
                            .put("priceBdt", plan.priceBdt)
                            .put("label", plan.label)
                    )
                }
                val payload = JSONObject().put(
                    "subscriptionConfig",
                    JSONObject()
                        .put("currency", "BDT")
                        .put("trialEnabled", config.trialEnabled)
                        .put("plans", plansJson)
                )
                val data = NetworkClient.executeAuthorizedJson(
                    method = "PATCH",
                    path = "/api/v1/admin/settings",
                    body = payload,
                    client = NetworkClient.admin,
                    notFoundHint = "Admin Settings API not found on server (404)."
                )
                val settings = data.optJSONObject("settings") ?: data
                Result.success(parseSubscriptionConfig(settings.optJSONObject("subscriptionConfig")))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    private fun parseSubscriptionConfig(
        obj: JSONObject?
    ): com.example.feature.subscription.AdminSubscriptionFeeConfig {
        val defaults = com.example.feature.subscription.AdminSubscriptionFeeConfig.defaultAdminFeePlans()
        val plansObj = obj?.optJSONObject("plans")
        val plans = defaults.map { def ->
            val p = plansObj?.optJSONObject(def.id)
            com.example.feature.subscription.AdminSubscriptionFeePlan(
                id = def.id,
                label = p?.optString("label")?.takeIf { it.isNotBlank() } ?: def.label,
                durationDays = def.durationDays,
                priceBdt = p?.optInt("priceBdt", def.priceBdt)?.takeIf { it >= 10 } ?: def.priceBdt,
                enabled = p?.optBoolean("enabled", def.enabled) ?: def.enabled
            )
        }
        return com.example.feature.subscription.AdminSubscriptionFeeConfig(
            currency = obj?.optString("currency", "BDT") ?: "BDT",
            trialEnabled = obj?.optBoolean("trialEnabled", true) ?: true,
            plans = plans
        )
    }

    private fun parseDashboard(data: JSONObject): AdminDashboardOverview {
        val studentsObj = data.optJSONObject("students") ?: JSONObject()
        val trendArr = studentsObj.optJSONArray("dailyActiveTrend") ?: JSONArray()

        val courseObj = data.optJSONObject("courseCompletion") ?: JSONObject()
        val modulesArr = courseObj.optJSONArray("modules") ?: JSONArray()

        val subObj = data.optJSONObject("subscriptions") ?: JSONObject()
        val byStatusArr = subObj.optJSONArray("byStatus") ?: JSONArray()
        val byPlanArr = subObj.optJSONArray("byPlan") ?: JSONArray()

        val purchasesObj = data.optJSONObject("purchases") ?: JSONObject()
        val recentPurchasesArr = purchasesObj.optJSONArray("recentPurchases") ?: JSONArray()

        val healthObj = data.optJSONObject("systemHealth") ?: JSONObject()
        val checksArr = healthObj.optJSONArray("checks") ?: JSONArray()

        return AdminDashboardOverview(
            generatedAt = data.optString("generatedAt"),
            students = AdminDashboardStudentsMetrics(
                totalRegistered = studentsObj.optInt("totalRegistered", 0),
                activeAccounts = studentsObj.optInt("activeAccounts", 0),
                activeLast7Days = studentsObj.optInt("activeLast7Days", 0),
                dailyActiveUsers = studentsObj.optInt("dailyActiveUsers", 0),
                dauPercentOfActive = studentsObj.optInt("dauPercentOfActive", 0),
                newToday = studentsObj.optInt("newToday", 0),
                newLast7Days = studentsObj.optInt("newLast7Days", 0),
                suspended = studentsObj.optInt("suspended", 0),
                deactivated = studentsObj.optInt("deactivated", 0),
                dailyActiveTrend = List(trendArr.length()) { i ->
                    val item = trendArr.getJSONObject(i)
                    AdminDauTrendPoint(
                        date = item.optString("date"),
                        dayShort = item.optString("dayShort"),
                        isToday = item.optBoolean("isToday", false),
                        activeUsers = item.optInt("activeUsers", 0)
                    )
                }
            ),
            courseCompletion = AdminDashboardCourseCompletion(
                overallPercent = courseObj.optInt("overallPercent", 0),
                publishedWords = courseObj.optInt("publishedWords", 0),
                publishedPatterns = courseObj.optInt("publishedPatterns", 0),
                publishedPassages = courseObj.optInt("publishedPassages", 0),
                vocabQuizAttempts = courseObj.optInt("vocabQuizAttempts", 0),
                readingQuizAttempts = courseObj.optInt("readingQuizAttempts", 0),
                avgReadingQuizScore = courseObj.optInt("avgReadingQuizScore", 0),
                modules = List(modulesArr.length()) { i ->
                    val m = modulesArr.getJSONObject(i)
                    AdminCourseModuleCompletion(
                        key = m.optString("key"),
                        title = m.optString("title"),
                        percent = m.optInt("percent", 0),
                        completions = m.optInt("completions", 0),
                        mastered = m.optInt("mastered", 0),
                        activeLearners = m.optInt("activeLearners", 0),
                        catalogCount = m.optInt("catalogCount", 0),
                        summary = m.optString("summary")
                    )
                }
            ),
            subscriptions = AdminDashboardSubscriptions(
                totalStudents = subObj.optInt("totalStudents", 0),
                paidActiveCount = subObj.optInt("paidActiveCount", 0),
                trialCount = subObj.optInt("trialCount", 0),
                freeCount = subObj.optInt("freeCount", 0),
                expiredCount = subObj.optInt("expiredCount", 0),
                cancelledCount = subObj.optInt("cancelledCount", 0),
                premiumOrTrialCount = subObj.optInt("premiumOrTrialCount", 0),
                paidConversionPercent = subObj.optInt("paidConversionPercent", 0),
                expiringSoonCount = subObj.optInt("expiringSoonCount", 0),
                byStatus = parseBuckets(byStatusArr),
                byPlan = parseBuckets(byPlanArr)
            ),
            purchases = AdminDashboardPurchases(
                totalRevenue = purchasesObj.optDouble("totalRevenue", 0.0),
                monthRevenue = purchasesObj.optDouble("monthRevenue", 0.0),
                todayRevenue = purchasesObj.optDouble("todayRevenue", 0.0),
                totalOrders = purchasesObj.optInt("totalOrders", 0),
                paidCount = purchasesObj.optInt("paidCount", 0),
                pendingCount = purchasesObj.optInt("pendingCount", 0),
                failedCount = purchasesObj.optInt("failedCount", 0),
                cancelledCount = purchasesObj.optInt("cancelledCount", 0),
                currency = purchasesObj.optString("currency", "BDT"),
                recentPurchases = List(recentPurchasesArr.length()) { i ->
                    val rp = recentPurchasesArr.getJSONObject(i)
                    AdminDashboardRecentPurchase(
                        purchaseId = rp.optString("purchaseId"),
                        tranId = rp.optString("tranId"),
                        courseTitle = rp.optString("courseTitle", "Course"),
                        studentName = rp.optString("studentName", "Student"),
                        status = rp.optString("status", "pending"),
                        amount = rp.optDouble("amount", 0.0),
                        currency = rp.optString("currency", "BDT"),
                        gateway = rp.optString("gateway", "sslcommerz"),
                        cardIssuer = rp.optString("cardIssuer"),
                        paidAt = if (rp.isNull("paidAt")) null else rp.optString("paidAt").takeIf { it.isNotBlank() && it != "null" },
                        createdAt = if (rp.isNull("createdAt")) null else rp.optString("createdAt").takeIf { it.isNotBlank() && it != "null" }
                    )
                }
            ),
            systemHealth = AdminDashboardSystemHealth(
                status = healthObj.optString("status", "healthy"),
                summaryLabel = healthObj.optString("summaryLabel", "Operational"),
                uptimeSeconds = healthObj.optLong("uptimeSeconds", 0L),
                uptimeLabel = healthObj.optString("uptimeLabel", "0s"),
                memoryUsedMb = healthObj.optInt("memoryUsedMb", 0),
                memoryRssMb = healthObj.optInt("memoryRssMb", 0),
                dbLatencyMs = if (healthObj.isNull("dbLatencyMs")) null else healthObj.optInt("dbLatencyMs", 0),
                fcmEnabledStudents = healthObj.optInt("fcmEnabledStudents", 0),
                checks = List(checksArr.length()) { i ->
                    val c = checksArr.getJSONObject(i)
                    AdminHealthCheckItem(
                        key = c.optString("key"),
                        label = c.optString("label"),
                        status = c.optString("status", "healthy"),
                        detail = c.optString("detail")
                    )
                }
            )
        )
    }

    private fun parseBuckets(arr: JSONArray): List<AdminSubscriptionBucket> =
        List(arr.length()) { i ->
            val b = arr.getJSONObject(i)
            AdminSubscriptionBucket(
                key = b.optString("key"),
                label = b.optString("label"),
                count = b.optInt("count", 0),
                percent = b.optInt("percent", 0)
            )
        }
}
