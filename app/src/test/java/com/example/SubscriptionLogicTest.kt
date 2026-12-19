package com.example

import com.example.feature.admin.AdminStudentRules
import com.example.feature.subscription.AdminSubscriptionFeeConfig
import com.example.feature.subscription.SubscriptionLogic
import com.example.feature.subscription.SubscriptionPlanItem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SubscriptionLogicTest {

    @Test
    fun formatPlanLabel_coversAllPlans() {
        assertEquals("1-Week Trial", SubscriptionLogic.formatPlanLabel("trial_weekly"))
        assertEquals("1 Month", SubscriptionLogic.formatPlanLabel("monthly"))
        assertEquals("6 Months", SubscriptionLogic.formatPlanLabel("half_yearly"))
        assertEquals("1 Year", SubscriptionLogic.formatPlanLabel("yearly"))
        assertEquals("Lifetime", SubscriptionLogic.formatPlanLabel("lifetime"))
        assertEquals("Free", SubscriptionLogic.formatPlanLabel("free"))
    }

    @Test
    fun validateFeeBdt_enforcesBounds() {
        assertNull(SubscriptionLogic.validateFeeBdt(""))
        assertNull(SubscriptionLogic.validateFeeBdt("9"))
        assertNull(SubscriptionLogic.validateFeeBdt("500001"))
        assertNull(SubscriptionLogic.validateFeeBdt("abc"))
        assertEquals(10, SubscriptionLogic.validateFeeBdt("10"))
        assertEquals(899, SubscriptionLogic.validateFeeBdt("899"))
        assertEquals(500000, SubscriptionLogic.validateFeeBdt("500000"))
    }

    @Test
    fun isPlanPurchasable_respectsPaymentsEnabledAndPlanFlags() {
        val activePlan = SubscriptionPlanItem(
            id = "trial_weekly",
            label = "1-Week Paid Trial",
            shortLabel = "7 Days",
            badge = "Paid Trial",
            description = "Trial",
            priceBdt = 49,
            durationDays = 7,
            enabled = true,
            isTrial = true,
            canBuy = true
        )
        assertTrue(SubscriptionLogic.isPlanPurchasable(activePlan, paymentsEnabled = true))
        assertFalse(SubscriptionLogic.isPlanPurchasable(activePlan, paymentsEnabled = false))
        assertFalse(SubscriptionLogic.isPlanPurchasable(activePlan.copy(canBuy = false), paymentsEnabled = true))
        assertFalse(SubscriptionLogic.isPlanPurchasable(activePlan.copy(enabled = false), paymentsEnabled = true))
    }

    @Test
    fun adminStudentRules_includesTrialAndHalfYearly() {
        assertTrue(AdminStudentRules.SUBSCRIPTION_PLAN_OPTIONS.contains("trial_weekly"))
        assertTrue(AdminStudentRules.SUBSCRIPTION_PLAN_OPTIONS.contains("half_yearly"))
        assertEquals("1-Week Trial", AdminStudentRules.normalizeStatusLabel("trial_weekly"))
        assertEquals("6 Months", AdminStudentRules.normalizeStatusLabel("half_yearly"))
        assertEquals(4, AdminSubscriptionFeeConfig.defaultAdminFeePlans().size)
    }
}
