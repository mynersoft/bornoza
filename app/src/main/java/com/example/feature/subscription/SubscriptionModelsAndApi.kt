package com.example.feature.subscription

import androidx.compose.runtime.Immutable
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import com.example.domain.model.SslCommerzCheckoutSession
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

@Immutable
data class SubscriptionPlanItem(
    val id: String,
    val label: String,
    val shortLabel: String,
    val badge: String,
    val description: String,
    val priceBdt: Int,
    val currency: String = "BDT",
    val durationDays: Int,
    val enabled: Boolean = true,
    val isTrial: Boolean = false,
    val highlighted: Boolean = false,
    val canBuy: Boolean = true,
    val unavailableReason: String = "",
    val features: List<String> = emptyList()
)

@Immutable
data class UserSubscriptionSummary(
    val status: String = "free",
    val plan: String = "free",
    val planLabel: String = "Free",
    val expiresAt: String? = null,
    val hasActiveSubscription: Boolean = false,
    val hasUsedPaidTrial: Boolean = false
)

@Immutable
data class SubscriptionPlansResponse(
    val currency: String = "BDT",
    val trialEnabled: Boolean = true,
    val paymentsEnabled: Boolean = true,
    val gatewayConfigured: Boolean = false,
    val isSandbox: Boolean = true,
    val plans: List<SubscriptionPlanItem> = emptyList(),
    val subscription: UserSubscriptionSummary? = null
)

@Immutable
data class SubscriptionOrderStatus(
    val purchaseId: String = "",
    val tranId: String = "",
    val planId: String = "",
    val planLabel: String = "",
    val status: String = "pending",
    val amount: Double = 0.0,
    val currency: String = "BDT",
    val hasAccess: Boolean = false,
    val message: String = "",
    val subscription: UserSubscriptionSummary? = null
)

@Immutable
data class AdminSubscriptionFeePlan(
    val id: String,
    val label: String,
    val durationDays: Int,
    val priceBdt: Int,
    val enabled: Boolean
)

@Immutable
data class AdminSubscriptionFeeConfig(
    val currency: String = "BDT",
    val trialEnabled: Boolean = true,
    val plans: List<AdminSubscriptionFeePlan> = defaultAdminFeePlans()
) {
    companion object {
        fun defaultAdminFeePlans(): List<AdminSubscriptionFeePlan> = listOf(
            AdminSubscriptionFeePlan("trial_weekly", "1-Week Paid Trial", 7, 49, true),
            AdminSubscriptionFeePlan("monthly", "1 Month Plan", 30, 199, true),
            AdminSubscriptionFeePlan("half_yearly", "6 Months Plan", 180, 899, true),
            AdminSubscriptionFeePlan("yearly", "1 Year Plan", 365, 1499, true)
        )
    }
}

object SubscriptionLogic {
    const val MIN_FEE_BDT = 10
    const val MAX_FEE_BDT = 500_000

    fun formatPlanLabel(plan: String): String = when (plan.trim().lowercase()) {
        "trial_weekly" -> "1-Week Trial"
        "monthly" -> "1 Month"
        "half_yearly" -> "6 Months"
        "yearly" -> "1 Year"
        "lifetime" -> "Lifetime"
        else -> "Free"
    }

    fun formatPriceBdt(priceBdt: Int): String = "৳%,d".format(priceBdt.coerceAtLeast(0))

    fun isPlanPurchasable(plan: SubscriptionPlanItem, paymentsEnabled: Boolean): Boolean =
        paymentsEnabled && plan.enabled && plan.canBuy

    fun validateFeeBdt(raw: String): Int? {
        val parsed = raw.trim().toIntOrNull() ?: return null
        return if (parsed in MIN_FEE_BDT..MAX_FEE_BDT) parsed else null
    }

    fun formatExpiryShort(iso: String?): String {
        if (iso.isNullOrBlank()) return "Lifetime access"
        return iso.take(10)
    }
}

object SubscriptionApi {

    suspend fun fetchPlans(): Result<SubscriptionPlansResponse> =
        withContext(Dispatchers.IO) {
            try {
                val raw = NetworkClient.executeOptionalAuthGetText("/api/v1/subscriptions/plans")
                val root = JSONObject(raw)
                val data = root.optJSONObject("data") ?: root
                val plansArr = data.optJSONArray("plans") ?: JSONArray()
                val plans = List(plansArr.length()) { idx ->
                    val o = plansArr.getJSONObject(idx)
                    val featuresArr = o.optJSONArray("features") ?: JSONArray()
                    SubscriptionPlanItem(
                        id = o.optString("id"),
                        label = o.optString("label"),
                        shortLabel = o.optString("shortLabel"),
                        badge = o.optString("badge"),
                        description = o.optString("description"),
                        priceBdt = o.optInt("priceBdt", 0),
                        currency = o.optString("currency", "BDT"),
                        durationDays = o.optInt("durationDays", 30),
                        enabled = o.optBoolean("enabled", true),
                        isTrial = o.optBoolean("isTrial", false),
                        highlighted = o.optBoolean("highlighted", false),
                        canBuy = o.optBoolean("canBuy", true),
                        unavailableReason = o.optString("unavailableReason"),
                        features = List(featuresArr.length()) { fIdx -> featuresArr.optString(fIdx) }
                    )
                }
                val subObj = data.optJSONObject("subscription")
                val sub = if (subObj != null) parseSubscriptionSummary(subObj) else null

                Result.success(
                    SubscriptionPlansResponse(
                        currency = data.optString("currency", "BDT"),
                        trialEnabled = data.optBoolean("trialEnabled", true),
                        paymentsEnabled = data.optBoolean("paymentsEnabled", true),
                        gatewayConfigured = data.optBoolean("gatewayConfigured", false),
                        isSandbox = data.optBoolean("isSandbox", true),
                        plans = plans,
                        subscription = sub
                    )
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun initCheckout(planId: String): Result<SslCommerzCheckoutSession> =
        withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().put("planId", planId)
                val data = NetworkClient.executeAuthorizedJson(
                    method = "POST",
                    path = "/api/payments/sslcommerz/subscription/init",
                    body = payload
                )
                val gatewayUrl = data.optString("gatewayUrl")
                if (gatewayUrl.isBlank()) {
                    throw IllegalStateException("Payment gateway URL was missing.")
                }
                Result.success(
                    SslCommerzCheckoutSession(
                        purchaseId = data.optString("purchaseId"),
                        tranId = data.optString("tranId"),
                        courseId = data.optString("planId", planId),
                        courseTitle = data.optString("planLabel", SubscriptionLogic.formatPlanLabel(planId)),
                        amount = data.optDouble("amount", 0.0),
                        currency = data.optString("currency", "BDT"),
                        gatewayUrl = gatewayUrl,
                        isSandbox = data.optBoolean("isSandbox", true)
                    )
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    suspend fun checkOrderStatus(tranId: String): Result<SubscriptionOrderStatus> =
        withContext(Dispatchers.IO) {
            try {
                val data = NetworkClient.executeAuthorizedJson(
                    method = "GET",
                    path = "/api/payments/sslcommerz/subscription/status?tranId=${java.net.URLEncoder.encode(tranId, "UTF-8")}"
                )
                val subObj = data.optJSONObject("subscription")
                Result.success(
                    SubscriptionOrderStatus(
                        purchaseId = data.optString("purchaseId"),
                        tranId = data.optString("tranId", tranId),
                        planId = data.optString("planId"),
                        planLabel = data.optString("planLabel"),
                        status = data.optString("status", "pending"),
                        amount = data.optDouble("amount", 0.0),
                        currency = data.optString("currency", "BDT"),
                        hasAccess = data.optBoolean("hasAccess", false),
                        message = data.optString("message"),
                        subscription = if (subObj != null) parseSubscriptionSummary(subObj) else null
                    )
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    private fun parseSubscriptionSummary(obj: JSONObject): UserSubscriptionSummary =
        UserSubscriptionSummary(
            status = obj.optString("status", "free"),
            plan = obj.optString("plan", "free"),
            planLabel = obj.optString("planLabel", SubscriptionLogic.formatPlanLabel(obj.optString("plan", "free"))),
            expiresAt = if (obj.isNull("expiresAt")) null else obj.optString("expiresAt").takeIf { it.isNotBlank() && it != "null" },
            hasActiveSubscription = obj.optBoolean("hasActiveSubscription", false),
            hasUsedPaidTrial = obj.optBoolean("hasUsedPaidTrial", false)
        )
}
