package com.example

import com.example.feature.admin.AdminPurchaseItem
import com.example.feature.admin.AdminPurchaseRules
import com.example.feature.admin.AdminPurchaseSummary
import com.example.feature.admin.AdminPurchasesUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AdminPurchasesParsingTest {

    @Test
    fun adminPurchaseRules_formatsCurrencyLabelsTimestampsAndStatuses() {
        assertEquals("৳990", AdminPurchaseRules.formatMoney(990.0, "BDT"))
        assertEquals("৳1,490.50", AdminPurchaseRules.formatMoney(1490.5, "BDT"))
        assertEquals("৳0", AdminPurchaseRules.formatMoney(-50.0, "BDT"))
        assertEquals("USD 49", AdminPurchaseRules.formatMoney(49.0, "USD"))

        assertEquals("Paid", AdminPurchaseRules.statusLabel("paid"))
        assertEquals("Pending", AdminPurchaseRules.statusLabel("pending"))
        assertEquals("Failed", AdminPurchaseRules.statusLabel("failed"))
        assertEquals("Validation Failed", AdminPurchaseRules.statusLabel("validation_failed"))
        assertEquals("Cancelled", AdminPurchaseRules.statusLabel("cancelled"))

        assertEquals(
            "SSLCOMMERZ · bKash",
            AdminPurchaseRules.gatewayLabel("sslcommerz", "bKash", "BKASH")
        )
        assertEquals(
            "Manual · Admin Grant",
            AdminPurchaseRules.gatewayLabel("manual", "Admin Grant", "MANUAL")
        )
        assertEquals("2026-11-28 06:00", AdminPurchaseRules.formatTimestamp("2026-11-28T06:00:00Z"))
        assertEquals("—", AdminPurchaseRules.formatTimestamp(null))
    }

    @Test
    fun adminPurchasesFilterOptionsAndStateDefaultsAreConsistent() {
        assertTrue(AdminPurchaseRules.STATUS_FILTERS.any { it.first == "all" })
        assertTrue(AdminPurchaseRules.STATUS_FILTERS.any { it.first == "paid" })
        assertTrue(AdminPurchaseRules.STATUS_FILTERS.any { it.first == "validation_failed" })
        assertTrue(AdminPurchaseRules.MANUAL_PAYMENT_METHODS.contains("bKash"))

        val state = AdminPurchasesUiState(
            items = listOf(
                AdminPurchaseItem(
                    purchaseId = "p1",
                    tranId = "EAI_123456",
                    studentName = "Mahir Hasan",
                    courseTitle = "Spoken English Mastery",
                    status = "paid",
                    amount = 990.0
                )
            ),
            summary = AdminPurchaseSummary(totalRevenue = 990.0, paidCount = 1, totalOrders = 1)
        )
        assertEquals(1, state.items.size)
        assertEquals(990.0, state.summary.totalRevenue, 0.01)
    }
}
