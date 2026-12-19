package com.example.feature.subscription

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.domain.model.SslCommerzCheckoutSession
import com.example.feature.courses.student.SslCommerzCheckoutDialog
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
data class SubscriptionUiState(
    val loading: Boolean = true,
    val data: SubscriptionPlansResponse? = null,
    val error: String? = null,
    val initiatingPlanId: String? = null,
    val checkoutSession: SslCommerzCheckoutSession? = null,
    val isVerifying: Boolean = false,
    val checkoutError: String? = null,
    val bannerMessage: String? = null,
    val bannerIsError: Boolean = false
)

class SubscriptionViewModel : ViewModel() {

    private val _state = MutableStateFlow(SubscriptionUiState())
    val state: StateFlow<SubscriptionUiState> = _state.asStateFlow()

    fun loadPlans(force: Boolean = false) {
        if (!force && _state.value.data != null && !_state.value.loading) return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            SubscriptionApi.fetchPlans()
                .onSuccess { res ->
                    _state.update { it.copy(loading = false, data = res, error = null) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = err.toUserFriendlyBackendMessage("Unable to load subscription plans.")
                        )
                    }
                }
        }
    }

    fun startCheckout(plan: SubscriptionPlanItem) {
        if (_state.value.initiatingPlanId != null) return
        viewModelScope.launch {
            _state.update {
                it.copy(
                    initiatingPlanId = plan.id,
                    checkoutError = null,
                    bannerMessage = null
                )
            }
            SubscriptionApi.initCheckout(plan.id)
                .onSuccess { session ->
                    _state.update {
                        it.copy(
                            initiatingPlanId = null,
                            checkoutSession = session,
                            checkoutError = null
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            initiatingPlanId = null,
                            bannerMessage = err.toUserFriendlyBackendMessage("Could not start SSLCOMMERZ checkout."),
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    fun verifyOrder(tranId: String, onSubscribed: () -> Unit) {
        if (_state.value.isVerifying) return
        viewModelScope.launch {
            _state.update { it.copy(isVerifying = true, checkoutError = null) }
            var attempts = 0
            while (attempts < 3) {
                attempts += 1
                val res = SubscriptionApi.checkOrderStatus(tranId)
                res.onSuccess { status ->
                    if (status.status == "paid") {
                        _state.update {
                            it.copy(
                                isVerifying = false,
                                checkoutSession = null,
                                bannerMessage = status.message.ifBlank {
                                    "Payment verified! Your premium subscription is now active."
                                },
                                bannerIsError = false
                            )
                        }
                        loadPlans(force = true)
                        onSubscribed()
                        return@launch
                    } else if (status.status != "pending") {
                        _state.update {
                            it.copy(
                                isVerifying = false,
                                checkoutError = status.message.ifBlank { "Payment was not completed." }
                            )
                        }
                        return@launch
                    }
                }.onFailure { err ->
                    _state.update {
                        it.copy(
                            isVerifying = false,
                            checkoutError = err.toUserFriendlyBackendMessage("Could not verify payment status.")
                        )
                    }
                    return@launch
                }
                if (attempts < 3) delay(1600L)
            }
            _state.update {
                it.copy(
                    isVerifying = false,
                    checkoutError = "Payment is still verifying. Tap Verify again in a moment."
                )
            }
        }
    }

    fun dismissCheckout() {
        _state.update { it.copy(checkoutSession = null, isVerifying = false, checkoutError = null) }
    }

    fun clearBanner() {
        _state.update { it.copy(bannerMessage = null) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubscriptionScreen(
    reasonPremium: Boolean = false,
    onNavigateBack: () -> Unit,
    onSubscribed: () -> Unit = {},
    vm: SubscriptionViewModel = viewModel()
) {
    val state by vm.state.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        vm.loadPlans(force = true)
    }

    state.checkoutSession?.let { session ->
        SslCommerzCheckoutDialog(
            session = session,
            isVerifying = state.isVerifying,
            errorMessage = state.checkoutError,
            onCallbackReached = { tranId, _ -> vm.verifyOrder(tranId, onSubscribed) },
            onManualVerify = { tranId, _ -> vm.verifyOrder(tranId, onSubscribed) },
            onDismiss = { vm.dismissCheckout() }
        )
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Bornoza Subscription",
                        fontWeight = FontWeight.Bold
                    )
                },
                navigationIcon = {
                    IconButton(
                        onClick = onNavigateBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("subscription_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = { vm.loadPlans(force = true) },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("subscription_refresh_button")
                    ) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Refresh subscription plans")
                    }
                }
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .widthIn(max = 600.dp)
                    .fillMaxSize()
                    .testTag("subscription_plan_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (reasonPremium && state.data?.subscription?.hasActiveSubscription != true) {
                    item(key = "premium_reason_banner") {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = MaterialTheme.colorScheme.secondaryContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Lock,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column {
                                    Text(
                                        text = "Premium Lesson Locked",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                    )
                                    Text(
                                        text = "Choose a paid trial or subscription plan below to unlock all premium patterns and Bangla explanations.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                    )
                                }
                            }
                        }
                    }
                }

                state.bannerMessage?.let { msg ->
                    item(key = "subscription_banner") {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (state.bannerIsError) {
                                MaterialTheme.colorScheme.errorContainer
                            } else {
                                MaterialTheme.colorScheme.primaryContainer
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = msg,
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                                color = if (state.bannerIsError) {
                                    MaterialTheme.colorScheme.onErrorContainer
                                } else {
                                    MaterialTheme.colorScheme.onPrimaryContainer
                                },
                                modifier = Modifier.padding(14.dp)
                            )
                        }
                    }
                }

                state.data?.subscription?.let { sub ->
                    item(key = "current_status") {
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.WorkspacePremium,
                                    contentDescription = null,
                                    tint = if (sub.hasActiveSubscription) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                                    modifier = Modifier.size(28.dp)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (sub.hasActiveSubscription) {
                                            "Active · ${sub.planLabel}"
                                        } else {
                                            "Free Plan"
                                        },
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Text(
                                        text = if (sub.hasActiveSubscription) {
                                            "Valid until ${SubscriptionLogic.formatExpiryShort(sub.expiresAt)}"
                                        } else {
                                            "Upgrade anytime with SSLCOMMERZ (bKash, Nagad, Cards)"
                                        },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }

                if (state.loading && state.data == null) {
                    item(key = "loading") {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 48.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator()
                        }
                    }
                } else if (state.error != null && state.data == null) {
                    item(key = "error") {
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(
                                    text = state.error.orEmpty(),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onErrorContainer
                                )
                                OutlinedButton(
                                    onClick = { vm.loadPlans(force = true) },
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Text("Retry")
                                }
                            }
                        }
                    }
                } else {
                    val paymentsEnabled = state.data?.paymentsEnabled ?: true
                    items(state.data?.plans.orEmpty(), key = { it.id }) { plan ->
                        SubscriptionPlanCard(
                            plan = plan,
                            paymentsEnabled = paymentsEnabled,
                            isBuying = state.initiatingPlanId == plan.id,
                            anyBuying = state.initiatingPlanId != null,
                            onSelect = { vm.startCheckout(plan) }
                        )
                    }

                    item(key = "trust_footer") {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Shield,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "Verified server-side SSLCOMMERZ checkout. Renewing adds days on top of your active plan and syncs with Web.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SubscriptionPlanCard(
    plan: SubscriptionPlanItem,
    paymentsEnabled: Boolean,
    isBuying: Boolean,
    anyBuying: Boolean,
    onSelect: () -> Unit
) {
    val purchasable = SubscriptionLogic.isPlanPurchasable(plan, paymentsEnabled)
    val borderColor = if (plan.highlighted) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.outlineVariant
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(if (plan.highlighted) 1.8.dp else 1.dp, borderColor),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("subscription_plan_card_${plan.id}")
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = plan.label,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "${plan.durationDays} days full access",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (plan.highlighted) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.primaryContainer
                    }
                ) {
                    Text(
                        text = plan.badge,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (plan.highlighted) {
                            MaterialTheme.colorScheme.onPrimary
                        } else {
                            MaterialTheme.colorScheme.onPrimaryContainer
                        },
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = SubscriptionLogic.formatPriceBdt(plan.priceBdt),
                    style = MaterialTheme.typography.headlineMedium.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = "/ ${plan.shortLabel}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 4.dp)
                )
            }

            Text(
                text = plan.description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                plan.features.forEach { feat ->
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CheckCircle,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier
                                .padding(top = 1.dp)
                                .size(16.dp)
                        )
                        Text(
                            text = feat,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }

            if (plan.unavailableReason.isNotBlank()) {
                Text(
                    text = plan.unavailableReason,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.error
                )
            }

            Spacer(Modifier.height(2.dp))

            Button(
                onClick = onSelect,
                enabled = purchasable && !anyBuying,
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (plan.highlighted) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.primaryContainer
                    },
                    contentColor = if (plan.highlighted) {
                        MaterialTheme.colorScheme.onPrimary
                    } else {
                        MaterialTheme.colorScheme.onPrimaryContainer
                    }
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .minimumInteractiveComponentSize()
                    .testTag("subscription_buy_button_${plan.id}")
            ) {
                if (isBuying) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp
                    )
                } else {
                    Text(
                        text = when {
                            !purchasable && plan.isTrial -> "Trial Already Used"
                            !purchasable -> "Unavailable"
                            plan.isTrial -> "Start Paid Trial"
                            else -> "Buy Now"
                        },
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}
