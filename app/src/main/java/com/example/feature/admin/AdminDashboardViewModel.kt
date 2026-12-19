package com.example.feature.admin

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.ads.AdMobManager
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.feature.subscription.AdminSubscriptionFeeConfig
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AdminDashboardUiState(
    val loading: Boolean = false,
    val refreshing: Boolean = false,
    val data: AdminDashboardOverview? = null,
    val error: String? = null,
    val adsEnabled: Boolean = AdMobManager.isAdsEnabled(),
    val adsControlSaving: Boolean = false,
    val adsControlMessage: String? = null,
    val subscriptionConfig: AdminSubscriptionFeeConfig = AdminSubscriptionFeeConfig(),
    val subscriptionFeeSaving: Boolean = false,
    val subscriptionFeeMessage: String? = null
)

class AdminDashboardViewModel : ViewModel() {

    private val _state = MutableStateFlow(AdminDashboardUiState())
    val state: StateFlow<AdminDashboardUiState> = _state.asStateFlow()

    fun loadDashboard(forceRefresh: Boolean = false) {
        val current = _state.value
        if (current.loading || current.refreshing) return
        if (!forceRefresh && current.data != null) return

        viewModelScope.launch {
            _state.update {
                if (it.data == null) {
                    it.copy(loading = true, error = null)
                } else {
                    it.copy(refreshing = true, error = null)
                }
            }

            val overviewDeferred = async { AdminDashboardApi.fetchDashboard() }
            val adsDeferred = async { AdminDashboardApi.fetchAdsEnabled() }
            val subCfgDeferred = async { AdminDashboardApi.fetchSubscriptionConfig() }

            val overviewResult = overviewDeferred.await()
            val adsResult = adsDeferred.await()
            val subCfgResult = subCfgDeferred.await()
            val resolvedAdsEnabled = adsResult.getOrNull() ?: _state.value.adsEnabled
            val resolvedSubConfig = subCfgResult.getOrNull() ?: _state.value.subscriptionConfig

            overviewResult
                .onSuccess { overview ->
                    _state.update {
                        it.copy(
                            loading = false,
                            refreshing = false,
                            data = overview,
                            error = null,
                            adsEnabled = resolvedAdsEnabled,
                            subscriptionConfig = resolvedSubConfig
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            loading = false,
                            refreshing = false,
                            error = err.toUserFriendlyBackendMessage("Could not load admin analytics right now."),
                            adsEnabled = resolvedAdsEnabled,
                            subscriptionConfig = resolvedSubConfig
                        )
                    }
                }
        }
    }

    fun toggleAdsEnabled(context: Context, enabled: Boolean) {
        if (_state.value.adsControlSaving) return
        val previous = _state.value.adsEnabled
        _state.update {
            it.copy(
                adsEnabled = enabled,
                adsControlSaving = true,
                adsControlMessage = null
            )
        }
        viewModelScope.launch {
            AdminDashboardApi.updateAdsEnabled(enabled)
                .onSuccess { saved ->
                    AdMobManager.setAdsEnabled(context, saved)
                    _state.update {
                        it.copy(
                            adsEnabled = saved,
                            adsControlSaving = false,
                            adsControlMessage = if (saved) {
                                "AdMob ads enabled across Android app and website."
                            } else {
                                "All AdMob ads stopped across Android app and website."
                            }
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            adsEnabled = previous,
                            adsControlSaving = false,
                            adsControlMessage = err.toUserFriendlyBackendMessage("Could not update AdMob setting.")
                        )
                    }
                }
        }
    }

    fun saveSubscriptionConfig(config: AdminSubscriptionFeeConfig) {
        if (_state.value.subscriptionFeeSaving) return
        _state.update { it.copy(subscriptionFeeSaving = true, subscriptionFeeMessage = null) }
        viewModelScope.launch {
            AdminDashboardApi.updateSubscriptionConfig(config)
                .onSuccess { saved ->
                    _state.update {
                        it.copy(
                            subscriptionConfig = saved,
                            subscriptionFeeSaving = false,
                            subscriptionFeeMessage = "Subscription fees updated on server."
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            subscriptionFeeSaving = false,
                            subscriptionFeeMessage = err.toUserFriendlyBackendMessage("Could not update subscription fees.")
                        )
                    }
                }
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun clearAdsControlMessage() {
        _state.update { it.copy(adsControlMessage = null) }
    }
}
