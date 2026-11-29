package com.example.feature.admin

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.toUserFriendlyBackendMessage
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToLong

@Immutable
data class AdminPurchasesUiState(
    val loading: Boolean = false,
    val submittingAction: Boolean = false,
    val items: List<AdminPurchaseItem> = emptyList(),
    val summary: AdminPurchaseSummary = AdminPurchaseSummary(),
    val courses: List<AdminPurchaseCourseOption> = emptyList(),
    val page: Int = 1,
    val total: Int = 0,
    val totalPages: Int = 1,
    val searchQuery: String = "",
    val statusFilter: String = "all",
    val courseFilterId: String = "",
    val selectedPurchase: AdminPurchaseItem? = null,
    val showManualGrantDialog: Boolean = false,
    val message: String? = null,
    val error: String? = null
)

object AdminPurchaseRules {
    val STATUS_FILTERS = listOf(
        "all" to "All",
        "paid" to "Paid",
        "pending" to "Pending",
        "failed" to "Failed",
        "validation_failed" to "Validation Failed",
        "cancelled" to "Cancelled"
    )

    val MANUAL_PAYMENT_METHODS = listOf(
        "Admin Grant",
        "bKash",
        "Nagad",
        "Bank Transfer",
        "Cash"
    )

    fun formatMoney(amount: Double, currency: String = "BDT"): String {
        val safeAmount = if (amount.isFinite() && amount >= 0) amount else 0.0
        val fmt = NumberFormat.getNumberInstance(Locale.US)
        val formatted = if (safeAmount % 1.0 == 0.0) {
            fmt.format(safeAmount.roundToLong())
        } else {
            String.format(Locale.US, "%,.2f", safeAmount)
        }
        val symbol = if (currency.equals("BDT", ignoreCase = true)) "৳" else "$currency "
        return "$symbol$formatted"
    }

    fun statusLabel(status: String): String = when (status.lowercase(Locale.US)) {
        "paid" -> "Paid"
        "pending" -> "Pending"
        "failed" -> "Failed"
        "cancelled" -> "Cancelled"
        "validation_failed" -> "Validation Failed"
        else -> status.replaceFirstChar { it.uppercase() }
    }

    fun gatewayLabel(gateway: String, cardIssuer: String, cardType: String): String {
        val base = if (gateway.equals("manual", ignoreCase = true)) "Manual" else "SSLCOMMERZ"
        val channel = cardIssuer.ifBlank { cardType }
        return if (channel.isNotBlank()) "$base · $channel" else base
    }

    fun formatTimestamp(iso: String?): String {
        if (iso.isNullOrBlank()) return "—"
        return iso.replace("T", " ").take(16)
    }
}

class AdminPurchasesViewModel : ViewModel() {

    private val _state = MutableStateFlow(AdminPurchasesUiState())
    val state: StateFlow<AdminPurchasesUiState> = _state.asStateFlow()

    private var searchJob: Job? = null
    private var loadedOnce = false

    fun loadInitial() {
        if (loadedOnce && (_state.value.items.isNotEmpty() || _state.value.summary.totalOrders > 0)) return
        loadedOnce = true
        loadPurchases(page = 1)
    }

    fun refresh() {
        loadPurchases(page = _state.value.page)
    }

    fun onSearchQueryChange(query: String) {
        _state.update { it.copy(searchQuery = query) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            delay(320L)
            loadPurchases(page = 1)
        }
    }

    fun setStatusFilter(status: String) {
        if (_state.value.statusFilter == status) return
        _state.update { it.copy(statusFilter = status) }
        loadPurchases(page = 1)
    }

    fun setCourseFilter(courseId: String) {
        val next = if (_state.value.courseFilterId == courseId) "" else courseId
        _state.update { it.copy(courseFilterId = next) }
        loadPurchases(page = 1)
    }

    fun loadPurchases(page: Int = 1) {
        val snap = _state.value
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            AdminPurchasesApi.listPurchases(
                page = page,
                limit = 20,
                search = snap.searchQuery,
                status = snap.statusFilter,
                courseId = snap.courseFilterId
            ).fold(
                onSuccess = { res ->
                    _state.update { cur ->
                        val refreshedSelected = cur.selectedPurchase?.let { sel ->
                            res.items.find { it.purchaseId == sel.purchaseId } ?: sel
                        }
                        cur.copy(
                            loading = false,
                            items = res.items,
                            summary = res.summary,
                            courses = res.courses,
                            page = res.page,
                            total = res.total,
                            totalPages = res.totalPages,
                            selectedPurchase = refreshedSelected,
                            error = null
                        )
                    }
                },
                onFailure = { err ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = err.toUserFriendlyBackendMessage("Failed to load course purchases.")
                        )
                    }
                }
            )
        }
    }

    fun openPurchaseDetail(item: AdminPurchaseItem) {
        _state.update { it.copy(selectedPurchase = item) }
    }

    fun closePurchaseDetail() {
        _state.update { it.copy(selectedPurchase = null) }
    }

    fun openManualGrantDialog() {
        _state.update { it.copy(showManualGrantDialog = true) }
    }

    fun closeManualGrantDialog() {
        _state.update { it.copy(showManualGrantDialog = false) }
    }

    fun performOrderAction(
        purchaseId: String,
        action: String,
        note: String = "",
        bankTranId: String = ""
    ) {
        if (_state.value.submittingAction) return
        viewModelScope.launch {
            _state.update { it.copy(submittingAction = true, error = null, message = null) }
            AdminPurchasesApi.updatePurchaseStatus(
                purchaseId = purchaseId,
                action = action,
                note = note,
                bankTranId = bankTranId
            ).fold(
                onSuccess = { res ->
                    _state.update { cur ->
                        cur.copy(
                            submittingAction = false,
                            items = cur.items.map {
                                if (it.purchaseId == res.purchase.purchaseId) res.purchase else it
                            },
                            selectedPurchase = res.purchase,
                            message = res.message
                        )
                    }
                    loadPurchases(page = _state.value.page)
                },
                onFailure = { err ->
                    _state.update {
                        it.copy(
                            submittingAction = false,
                            error = err.toUserFriendlyBackendMessage("Could not update order.")
                        )
                    }
                }
            )
        }
    }

    fun createManualGrant(
        studentEmailOrId: String,
        courseId: String,
        amount: Double?,
        paymentMethod: String,
        note: String
    ) {
        if (_state.value.submittingAction) return
        viewModelScope.launch {
            _state.update { it.copy(submittingAction = true, error = null, message = null) }
            AdminPurchasesApi.createManualPurchase(
                studentEmailOrId = studentEmailOrId,
                courseId = courseId,
                amount = amount,
                paymentMethod = paymentMethod,
                note = note
            ).fold(
                onSuccess = { res ->
                    _state.update {
                        it.copy(
                            submittingAction = false,
                            showManualGrantDialog = false,
                            message = res.message
                        )
                    }
                    loadPurchases(page = 1)
                },
                onFailure = { err ->
                    _state.update {
                        it.copy(
                            submittingAction = false,
                            error = err.toUserFriendlyBackendMessage("Could not grant course access.")
                        )
                    }
                }
            )
        }
    }

    fun clearBanner() {
        _state.update { it.copy(message = null, error = null) }
    }
}
