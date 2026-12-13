package com.example.feature.reading.ui

import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.example.core.common.UiState
import com.example.feature.reading.PassageReaderViewModel
import com.example.feature.reading.ReadingDashboardViewModel
import com.example.feature.reading.ReadingSettingsViewModel

private object ReadingRoutes {
    const val DASHBOARD = "reading_dashboard"
    const val READER = "reading_reader"
    const val SETTINGS = "reading_settings"
}

@Composable
fun ReadingRoute(
    onBack: () -> Unit
) {
    val navController = rememberNavController()
    val dashboardVm: ReadingDashboardViewModel = viewModel()

    NavHost(
        navController = navController,
        startDestination = ReadingRoutes.DASHBOARD
    ) {
        composable(ReadingRoutes.DASHBOARD) {
            ReadingDashboardScreen(
                viewModel = dashboardVm,
                onBack = onBack,
                onOpenPassage = { passageId, readOnly ->
                    navController.navigate("${ReadingRoutes.READER}/${Uri.encode(passageId)}?readOnly=$readOnly")
                },
                onOpenSettings = {
                    navController.navigate(ReadingRoutes.SETTINGS)
                }
            )
        }

        composable(
            route = "${ReadingRoutes.READER}/{passageId}?readOnly={readOnly}",
            arguments = listOf(
                navArgument("passageId") { type = NavType.StringType },
                navArgument("readOnly") {
                    type = NavType.BoolType
                    defaultValue = false
                }
            )
        ) { entry ->
            val passageId = entry.arguments?.getString("passageId").orEmpty()
            val readOnly = entry.arguments?.getBoolean("readOnly") ?: false
            val readerVm: PassageReaderViewModel = viewModel(key = "reader_${passageId}_$readOnly")
            val dashState by dashboardVm.dashboardState.collectAsStateWithLifecycle()
            val filterState by dashboardVm.filterState.collectAsStateWithLifecycle()
            val stats = (dashState as? UiState.Success)?.data?.stats
            LaunchedEffect(passageId, readOnly, stats?.todayMinutes, stats?.dailyGoalMinutes) {
                if (!readOnly) {
                    stats?.let { readerVm.setDailyGoalContext(it.todayMinutes, it.dailyGoalMinutes) }
                }
            }
            val orderedPassages = remember(filterState.passages, dashState) {
                val dash = (dashState as? UiState.Success)?.data
                filterState.passages.ifEmpty {
                    (dash?.recommended.orEmpty() + dash?.recent.orEmpty()).distinctBy { it.id }
                }
            }
            val nextPassage = remember(orderedPassages, passageId) {
                val idx = orderedPassages.indexOfFirst { it.id == passageId }
                when {
                    idx in 0 until orderedPassages.lastIndex -> orderedPassages[idx + 1]
                    idx == -1 -> orderedPassages.firstOrNull { it.id != passageId }
                    else -> null
                }
            }
            PassageReaderScreen(
                passageId = passageId,
                readOnly = readOnly,
                viewModel = readerVm,
                nextPassageTitle = nextPassage?.title,
                onNextPassage = nextPassage?.let { next ->
                    {
                        navController.navigate("${ReadingRoutes.READER}/${Uri.encode(next.id)}?readOnly=$readOnly") {
                            popUpTo("${ReadingRoutes.READER}/{passageId}?readOnly={readOnly}") {
                                inclusive = true
                            }
                            launchSingleTop = true
                        }
                    }
                },
                onBack = {
                    navController.popBackStack()
                    dashboardVm.loadAll(silent = true)
                }
            )
        }

        composable(ReadingRoutes.SETTINGS) {
            val settingsVm: ReadingSettingsViewModel = viewModel()
            ReadingSettingsScreen(
                viewModel = settingsVm,
                onBack = {
                    navController.popBackStack()
                    dashboardVm.loadAll(silent = true)
                }
            )
        }
    }
}
