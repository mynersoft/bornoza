package com.example.feature.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.ManageAccounts
import androidx.compose.material.icons.filled.MarkEmailUnread
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.Style
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.isSystemInDarkTheme
import com.example.R
import com.example.core.common.UiState
import com.example.core.ui.BannerTone
import com.example.core.ui.OfflineStatusCard
import com.example.core.ui.StatusBanner
import com.example.core.ui.StudentAvatarImage
import com.example.domain.model.UserProfile
import com.example.domain.model.UserSession
import com.example.ui.theme.AppThemeManager
import com.example.ui.theme.LocalIsDarkTheme

private val HomeEmerald = Color(0xFF0E6B3B)
private val HomeEmeraldBright = Color(0xFF15803D)
private val HomeFlameOrange = Color(0xFFF97316)

@Composable
private fun homeBgColor(): Color = if (LocalIsDarkTheme.current) Color(0xFF0B1120) else Color(0xFFF8FAF9)

@Composable
private fun homeCardColor(): Color = if (LocalIsDarkTheme.current) Color(0xFF131C31) else Color.White

@Composable
private fun homeBorderColor(): Color = if (LocalIsDarkTheme.current) Color(0xFF23304A) else Color(0xFFE5E7EB)

@Composable
private fun homeTextPrimary(): Color = if (LocalIsDarkTheme.current) Color(0xFFF8FAFC) else Color(0xFF111827)

@Composable
private fun homeTextMuted(): Color = if (LocalIsDarkTheme.current) Color(0xFF94A3B8) else Color(0xFF6B7280)

@Composable
private fun homeAccentEmerald(): Color = if (LocalIsDarkTheme.current) Color(0xFF34D399) else HomeEmerald

@Composable
fun DashboardScreen(
    profileState: UiState<UserProfile?>,
    sessionsState: UiState<List<UserSession>>,
    fallbackEmail: String,
    isEmailVerified: Boolean,
    actionState: DashboardActionState,
    bottomBar: @Composable () -> Unit = {},
    isOnline: Boolean = true,
    showMenuButton: Boolean = true,
    unreadNotificationCount: Int = 0,
    hasPasswordProvider: Boolean = false,
    onOpenNotifications: () -> Unit = {},
    onCheckVerification: () -> Unit = {},
    onResendVerification: () -> Unit = {},
    onOpenMenu: () -> Unit = {},
    onOpenProfile: () -> Unit,
    onOpenSessions: () -> Unit,
    onOpenSecurity: () -> Unit,
    onOpenDailyPlan: () -> Unit = {},
    onOpenCommunity: () -> Unit = {},
    onOpenWritingAssistant: () -> Unit = {},
    onOpenSpeaking: () -> Unit = {},
    onOpenSentenceLearning: () -> Unit = {},
    onOpenVocabulary: () -> Unit = {},
    onOpenReading: () -> Unit = {},
    onOpenCourses: () -> Unit = {},
    onOpenChat: () -> Unit = {},
    onOpenVideoCalls: () -> Unit = {},
    onOpenRandomVideoCalls: () -> Unit = {},
    onOpenProgress: () -> Unit = {},
    onRetryBackendSync: () -> Unit = {},
    onSignOut: () -> Unit
) {
    val profile = (profileState as? UiState.Success)?.data
    val streakDays = (profile?.streakDays ?: 1L).toInt().coerceAtLeast(1)
    val displayName = profile?.displayName?.takeIf { it.isNotBlank() } ?: "Learner"
    val level = profile?.safeLevel?.displayName ?: "Beginner"
    val currentDay = (profile?.currentDay ?: 1L).toInt().coerceIn(1, 60)
    val activeSessionsCount = (sessionsState as? UiState.Success)?.data
        ?.count { it.activeSession } ?: 1

    val avatarUrl = actionState.avatarUrl
    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        containerColor = homeBgColor(),
        bottomBar = bottomBar,
        topBar = {
            HomeTopHeader(
                streakDays = streakDays,
                displayName = displayName,
                avatarUrl = avatarUrl,
                showMenuButton = showMenuButton,
                unreadNotificationCount = unreadNotificationCount,
                onOpenMenu = onOpenMenu,
                onOpenNotifications = onOpenNotifications,
                onStreakClick = onOpenProgress,
                onAvatarClick = onOpenProgress
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when (profileState) {
                is UiState.Loading -> {
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator(color = homeAccentEmerald())
                    }
                }

                is UiState.Error -> {
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 600.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        if (!isOnline) {
                            item {
                                OfflineStatusCard(
                                    isReconnecting = actionState.isSyncingBackend,
                                    onRetry = onRetryBackendSync
                                )
                            }
                        } else {
                            item {
                                StatusBanner(message = profileState.message, tone = BannerTone.ERROR)
                            }
                            if (!actionState.backendSyncError.isNullOrBlank()) {
                                item {
                                    BackendSyncWarningCard(
                                        error = actionState.backendSyncError,
                                        isSyncing = actionState.isSyncingBackend,
                                        onRetry = onRetryBackendSync
                                    )
                                }
                            }
                        }
                        item {
                            AllHomeFeaturesSection(
                                level = level,
                                currentDay = currentDay,
                                onOpenDailyPlan = onOpenDailyPlan,
                                onOpenCommunity = onOpenCommunity,
                                onOpenWritingAssistant = onOpenWritingAssistant,
                                onOpenSentenceLearning = onOpenSentenceLearning,
                                onOpenVocabulary = onOpenVocabulary,
                                onOpenReading = onOpenReading,
                                onOpenCourses = onOpenCourses,
                                onOpenSpeaking = onOpenSpeaking,
                                onOpenChat = onOpenChat,
                                onOpenVideoCalls = onOpenVideoCalls,
                                onOpenRandomVideoCalls = onOpenRandomVideoCalls,
                                onOpenProgress = onOpenProgress
                            )
                        }
                        item {
                            HomeAdMobBanner(isOnline = isOnline)
                        }
                        item {
                            AccountControlsSection(
                                activeSessionsCount = activeSessionsCount,
                                isBusy = actionState.isBusy,
                                onOpenProfile = onOpenProfile,
                                onOpenSessions = onOpenSessions,
                                onOpenSecurity = onOpenSecurity,
                                onSignOut = onSignOut
                            )
                        }
                    }
                }

                is UiState.Success -> {
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 600.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        if (!actionState.bannerMessage.isNullOrBlank()) {
                            item {
                                StatusBanner(
                                    message = actionState.bannerMessage,
                                    tone = actionState.bannerTone
                                )
                            }
                        }

                        if (hasPasswordProvider && !isEmailVerified) {
                            item {
                                VerifyEmailPendingBannerCard(
                                    email = profile?.email?.takeIf { it.isNotBlank() } ?: fallbackEmail,
                                    isBusy = actionState.isVerificationBusy,
                                    onCheckVerification = onCheckVerification,
                                    onResendVerification = onResendVerification
                                )
                            }
                        }

                        if (!isOnline) {
                            item {
                                OfflineStatusCard(
                                    isReconnecting = actionState.isSyncingBackend,
                                    onRetry = onRetryBackendSync
                                )
                            }
                        } else if (!actionState.backendSyncError.isNullOrBlank()) {
                            item {
                                BackendSyncWarningCard(
                                    error = actionState.backendSyncError,
                                    isSyncing = actionState.isSyncingBackend,
                                    onRetry = onRetryBackendSync
                                )
                            }
                        }

                        // All Learning Features displayed prominently on Home Page
                        item {
                            AllHomeFeaturesSection(
                                level = level,
                                currentDay = currentDay,
                                onOpenDailyPlan = onOpenDailyPlan,
                                onOpenCommunity = onOpenCommunity,
                                onOpenWritingAssistant = onOpenWritingAssistant,
                                onOpenSentenceLearning = onOpenSentenceLearning,
                                onOpenVocabulary = onOpenVocabulary,
                                onOpenReading = onOpenReading,
                                onOpenCourses = onOpenCourses,
                                onOpenSpeaking = onOpenSpeaking,
                                onOpenChat = onOpenChat,
                                onOpenVideoCalls = onOpenVideoCalls,
                                onOpenRandomVideoCalls = onOpenRandomVideoCalls,
                                onOpenProgress = onOpenProgress
                            )
                        }

                        // Google AdMob Banner (Home Screen Only)
                        item {
                            HomeAdMobBanner(isOnline = isOnline)
                        }

                        // Account & Security Controls
                        item {
                            AccountControlsSection(
                                activeSessionsCount = activeSessionsCount,
                                isBusy = actionState.isBusy,
                                onOpenProfile = onOpenProfile,
                                onOpenSessions = onOpenSessions,
                                onOpenSecurity = onOpenSecurity,
                                onSignOut = onSignOut
                            )
                        }

                        item { Spacer(modifier = Modifier.height(10.dp)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeTopHeader(
    streakDays: Int,
    displayName: String,
    avatarUrl: String? = null,
    showMenuButton: Boolean,
    unreadNotificationCount: Int = 0,
    onOpenMenu: () -> Unit,
    onOpenNotifications: () -> Unit = {},
    onStreakClick: () -> Unit,
    onAvatarClick: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val context = LocalContext.current
    val systemDark = isSystemInDarkTheme()
    val headerBg = if (isDark) Color(0xFF111827) else Color.White
    val pillBg = if (isDark) Color(0xFF1E293B) else Color(0xFFF3F4F6)

    Surface(
        color = headerBg,
        shadowElevation = 1.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.statusBars)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (showMenuButton) {
                    IconButton(
                        onClick = onOpenMenu,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("student_sidebar_menu_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Menu,
                            contentDescription = "Open student menu",
                            tint = homeTextPrimary()
                        )
                    }
                }
                Text(
                    text = buildAnnotatedString {
                        withStyle(SpanStyle(color = homeAccentEmerald(), fontWeight = FontWeight.ExtraBold)) {
                            append("English")
                        }
                        withStyle(SpanStyle(color = homeTextPrimary(), fontWeight = FontWeight.ExtraBold)) {
                            append(" AI")
                        }
                    },
                    style = MaterialTheme.typography.titleLarge,
                    letterSpacing = (-0.3).sp,
                    modifier = if (!showMenuButton) Modifier.padding(start = 4.dp) else Modifier
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                // Notification Bell
                IconButton(
                    onClick = onOpenNotifications,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("home_notifications_button")
                ) {
                    BadgedBox(
                        badge = {
                            if (unreadNotificationCount > 0) {
                                Badge {
                                    Text(if (unreadNotificationCount > 9) "9+" else "$unreadNotificationCount")
                                }
                            }
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Notifications,
                            contentDescription = "Notifications",
                            tint = homeTextPrimary()
                        )
                    }
                }

                // Quick Light/Dark Mode Toggle
                IconButton(
                    onClick = { AppThemeManager.toggleLightDark(context, systemDark) },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("home_theme_toggle_button")
                ) {
                    Icon(
                        imageVector = if (isDark) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                        contentDescription = if (isDark) "Switch to light mode" else "Switch to dark mode",
                        tint = if (isDark) Color(0xFFFCD34D) else Color(0xFF334155)
                    )
                }

                // Streak pill
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = pillBg,
                    modifier = Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .clickable(onClick = onStreakClick)
                        .minimumInteractiveComponentSize()
                        .testTag("home_streak_pill")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.LocalFireDepartment,
                            contentDescription = "Streak days",
                            tint = HomeFlameOrange,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "$streakDays",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = homeTextPrimary()
                        )
                    }
                }

                // Right: Student avatar -> Student Profile / Progress Dashboard
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onAvatarClick)
                        .testTag("home_student_avatar_button"),
                    contentAlignment = Alignment.Center
                ) {
                    StudentAvatarImage(
                        photoUrl = avatarUrl,
                        contentDescription = "$displayName student dashboard",
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .border(1.5.dp, if (isDark) Color(0xFF34D399) else Color(0xFFD1FAE5), CircleShape)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .padding(2.dp)
                            .size(11.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF16A34A))
                            .border(1.5.dp, headerBg, CircleShape)
                    )
                }
            }
        }
    }
}

@Composable
private fun AllHomeFeaturesSection(
    level: String,
    currentDay: Int,
    onOpenDailyPlan: () -> Unit = {},
    onOpenCommunity: () -> Unit = {},
    onOpenWritingAssistant: () -> Unit = {},
    onOpenSentenceLearning: () -> Unit,
    onOpenVocabulary: () -> Unit,
    onOpenReading: () -> Unit,
    onOpenCourses: () -> Unit = {},
    onOpenSpeaking: () -> Unit,
    onOpenChat: () -> Unit,
    onOpenVideoCalls: () -> Unit = {},
    onOpenRandomVideoCalls: () -> Unit = {},
    onOpenProgress: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // 0. 10 min Goal — CEFR Pattern & Vocabulary Revision Hero Card
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color.Transparent,
            shadowElevation = 3.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .clickable(onClick = onOpenDailyPlan)
                .testTag("nav_daily_plan_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF06281E), Color(0xFF0B4F3A), Color(0xFF172554))
                        )
                    )
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = "10 Min / Day", bg = Color.White, fg = Color(0xFF064E3B))
                            HeroPillBadge(
                                text = "Pattern + Vocab · CEFR",
                                bg = Color.White.copy(alpha = 0.18f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "10 min Goal",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(
                            text = "Daily CEFR-matched Pattern & Vocabulary revision session in 10 focused minutes",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.9f),
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Button(
                            onClick = onOpenDailyPlan,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = Color(0xFF064E3B)
                            ),
                            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("quick_nav_daily_plan_button")
                        ) {
                            Text("Start 10 min Goal", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(6.dp))
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(72.dp)
                            .clip(RoundedCornerShape(20.dp))
                            .background(Color.White.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CalendarToday,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(34.dp)
                        )
                    }
                }
            }
        }

        val isDarkGrid = LocalIsDarkTheme.current
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            HomeFeatureGridCard(
                icon = Icons.Filled.Groups,
                title = "Community & XP",
                subtitle = "Write posts, tap words & climb XP leaderboard",
                accent = if (isDarkGrid) Color(0xFFFBBF24) else Color(0xFFD97706),
                accentBg = if (isDarkGrid) Color(0xFF451A03) else Color(0xFFFEF3C7),
                testTag = "quick_nav_community_button",
                onClick = onOpenCommunity,
                modifier = Modifier.weight(1f)
            )
            HomeFeatureGridCard(
                icon = Icons.Filled.AutoFixHigh,
                title = "Writing Assistant",
                subtitle = "Grammar, spelling & Bangla explanations",
                accent = if (isDarkGrid) Color(0xFF34D399) else Color(0xFF059669),
                accentBg = if (isDarkGrid) Color(0xFF064E3B) else Color(0xFFD1FAE5),
                testTag = "quick_nav_writing_button",
                onClick = onOpenWritingAssistant,
                modifier = Modifier.weight(1f)
            )
        }

        // 1. Spoken English & Sentence Patterns (Purple-Indigo Hero Card matching Image 3)
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color.Transparent,
            shadowElevation = 3.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .clickable(onClick = onOpenSentenceLearning)
                .testTag("nav_patterns_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF312E81), Color(0xFF5B21B6))
                        )
                    )
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Spoken English",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = level, bg = Color.White, fg = Color(0xFF4338CA))
                            HeroPillBadge(
                                text = "Day $currentDay · Patterns",
                                bg = Color.White.copy(alpha = 0.2f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "Real-life sentence patterns with Bangla meaning & speaking drills",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.88f),
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Button(
                            onClick = onOpenSentenceLearning,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = Color(0xFF312E81)
                            ),
                            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("quick_nav_patterns_button")
                        ) {
                            Text("Start Learning", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(6.dp))
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    // Circular visual accent on right (matching Image 3)
                    Box(
                        modifier = Modifier
                            .size(92.dp)
                            .clip(CircleShape)
                            .background(Color.White.copy(alpha = 0.16f))
                            .border(3.dp, Color.White.copy(alpha = 0.7f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.GraphicEq,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(44.dp)
                        )
                    }
                }
            }
        }

        // 2. Vocabulary Mastery (Emerald Green Hero Card matching Image 3)
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color.Transparent,
            shadowElevation = 3.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .clickable(onClick = onOpenVocabulary)
                .testTag("nav_vocabulary_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF064E3B), Color(0xFF15803D))
                        )
                    )
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Vocabulary",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = level, bg = Color.White, fg = HomeEmerald)
                            HeroPillBadge(
                                text = "5 Words Daily",
                                bg = Color.White.copy(alpha = 0.2f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "Flashcards, Bangla quizzes, sentence building & SRS review",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.88f),
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Button(
                            onClick = onOpenVocabulary,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = HomeEmerald
                            ),
                            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("quick_nav_vocabulary_button")
                        ) {
                            Text("Start Learning", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(6.dp))
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    // Stacked mini flashcard graphic matching Image 3
                    Box(
                        modifier = Modifier.size(width = 92.dp, height = 104.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White.copy(alpha = 0.28f),
                            modifier = Modifier
                                .size(width = 76.dp, height = 92.dp)
                                .offset(x = (-8).dp, y = 4.dp)
                                .rotate(-7f)
                        ) {}
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            shadowElevation = 4.dp,
                            modifier = Modifier
                                .size(width = 82.dp, height = 96.dp)
                                .offset(x = 4.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(8.dp),
                                verticalArrangement = Arrangement.SpaceBetween
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(42.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(Color(0xFFD1FAE5)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Style,
                                        contentDescription = null,
                                        tint = HomeEmerald,
                                        modifier = Modifier.size(22.dp)
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "fluent",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF111827),
                                            maxLines = 1
                                        )
                                        Text(
                                            text = "সাবলীল",
                                            fontSize = 8.sp,
                                            color = Color(0xFF6B7280),
                                            maxLines = 1
                                        )
                                    }
                                    Box(
                                        modifier = Modifier
                                            .size(18.dp)
                                            .clip(CircleShape)
                                            .background(HomeEmeraldBright),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            Icons.Filled.PlayArrow,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(12.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. Reading Practice Card (Teal Gradient Card)
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = Color.Transparent,
            shadowElevation = 2.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .clickable(onClick = onOpenReading)
                .testTag("nav_reading_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF0F766E), Color(0xFF0D9488))
                        )
                    )
                    .padding(18.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = "CEFR A1–C2", bg = Color.White, fg = Color(0xFF0F766E))
                            HeroPillBadge(
                                text = "Read Aloud & Quiz",
                                bg = Color.White.copy(alpha = 0.2f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "Reading Practice",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Text(
                            text = "Listen with audio sync, tap any word for Bangla meaning & check text matching",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.88f)
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Button(
                            onClick = onOpenReading,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = Color(0xFF0F766E)
                            ),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("quick_nav_reading_button")
                        ) {
                            Text("Start Reading", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(6.dp))
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(Color.White.copy(alpha = 0.18f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.AutoStories,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(32.dp)
                        )
                    }
                }
            }
        }

        // 4. Structured Courses Card (Royal Blue Gradient Card)
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = Color.Transparent,
            shadowElevation = 2.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .clickable(onClick = onOpenCourses)
                .testTag("nav_courses_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF1D4ED8), Color(0xFF0369A1))
                        )
                    )
                    .padding(18.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = "Modules & Lessons", bg = Color.White, fg = Color(0xFF1D4ED8))
                            HeroPillBadge(
                                text = "Video · PDF · Notes",
                                bg = Color.White.copy(alpha = 0.2f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "Structured Courses",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Text(
                            text = "Step-by-step video lessons, downloadable PDFs, rich notes & offline mode",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.88f)
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Button(
                            onClick = onOpenCourses,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = Color(0xFF1D4ED8)
                            ),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("quick_nav_courses_button")
                        ) {
                            Text("Browse Courses", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(6.dp))
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(Color.White.copy(alpha = 0.18f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.School,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(32.dp)
                        )
                    }
                }
            }
        }

        // 5 & 6. AI Speaking Partner + Student English Chat (2-Column Grid)
        val isDark = LocalIsDarkTheme.current
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            HomeFeatureGridCard(
                icon = Icons.Filled.Mic,
                title = "AI Speaking",
                subtitle = "Real-time voice chat & instant corrections",
                accent = if (isDark) Color(0xFF60A5FA) else Color(0xFF2563EB),
                accentBg = if (isDark) Color(0xFF1E3A5F) else Color(0xFFDBEAFE),
                testTag = "quick_nav_speaking_button",
                onClick = onOpenSpeaking,
                modifier = Modifier.weight(1f)
            )
            HomeFeatureGridCard(
                icon = Icons.Filled.Forum,
                title = "Student Chat",
                subtitle = "Study groups, 1-on-1 & handwriting OCR",
                accent = homeAccentEmerald(),
                accentBg = if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5),
                testTag = "quick_nav_chat_button",
                onClick = onOpenChat,
                modifier = Modifier.weight(1f)
            )
        }

        // 7. Live Video Calls Card (1-on-1 + Public/Private Group Rooms)
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = Color.Transparent,
            shadowElevation = 2.dp,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .clickable(onClick = onOpenVideoCalls)
                .testTag("nav_video_calls_card")
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(Color(0xFF7C3AED), Color(0xFFDB2777))
                        )
                    )
                    .padding(18.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            HeroPillBadge(text = "1-on-1 & Group", bg = Color.White, fg = Color(0xFF7C3AED))
                            HeroPillBadge(
                                text = "Public · Private Code",
                                bg = Color.White.copy(alpha = 0.2f),
                                fg = Color.White
                            )
                        }
                        Text(
                            text = "Live Video Practice Calls",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Text(
                            text = "Practice face-to-face English with WhatsApp-style video calls, online random match, or group rooms",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.9f)
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Button(
                                onClick = onOpenRandomVideoCalls,
                                shape = CircleShape,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Color(0xFF25D366),
                                    contentColor = Color(0xFF0B141A)
                                ),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("quick_nav_random_video_button")
                            ) {
                                Icon(
                                    Icons.Filled.Shuffle,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(5.dp))
                                Text("Random Call", fontWeight = FontWeight.ExtraBold)
                            }
                            Button(
                                onClick = onOpenVideoCalls,
                                shape = CircleShape,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Color.White,
                                    contentColor = Color(0xFF075E54)
                                ),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("quick_nav_video_calls_button")
                            ) {
                                Text("Rooms", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.width(4.dp))
                                Icon(
                                    Icons.AutoMirrored.Filled.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(Color.White.copy(alpha = 0.18f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Videocam,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(32.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HeroPillBadge(
    text: String,
    bg: Color,
    fg: Color
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = bg
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = fg,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

@Composable
private fun HomeFeatureGridCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    accent: Color,
    accentBg: Color,
    testTag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = homeCardColor(),
        border = BorderStroke(1.dp, homeBorderColor()),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClick = onClick)
            .testTag(testTag)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(accentBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(22.dp)
                )
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = homeTextPrimary(),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = homeTextMuted(),
                minLines = 2,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = "Open",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = accent
                )
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(14.dp)
                )
            }
        }
    }
}

@Composable
private fun AccountControlsSection(
    activeSessionsCount: Int,
    isBusy: Boolean,
    onOpenProfile: () -> Unit,
    onOpenSessions: () -> Unit,
    onOpenSecurity: () -> Unit,
    onSignOut: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            text = "Account & Settings",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = homeTextPrimary()
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            CompactAccountTile(
                icon = Icons.Filled.ManageAccounts,
                label = "Profile",
                testTag = "quick_nav_profile_button",
                onClick = onOpenProfile,
                modifier = Modifier.weight(1f)
            )
            CompactAccountTile(
                icon = Icons.Filled.Devices,
                label = "Sessions ($activeSessionsCount)",
                testTag = "quick_nav_sessions_button",
                onClick = onOpenSessions,
                modifier = Modifier.weight(1f)
            )
            CompactAccountTile(
                icon = Icons.Filled.Security,
                label = "Security",
                testTag = "quick_nav_security_button",
                onClick = onOpenSecurity,
                modifier = Modifier.weight(1f)
            )
        }

        OutlinedButton(
            onClick = onSignOut,
            enabled = !isBusy,
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.outlinedButtonColors(
                contentColor = MaterialTheme.colorScheme.error
            ),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.45f)),
            modifier = Modifier
                .fillMaxWidth()
                .minimumInteractiveComponentSize()
                .height(48.dp)
                .testTag("dashboard_bottom_sign_out_button")
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Filled.Logout,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = "Sign Out",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

@Composable
private fun CompactAccountTile(
    icon: ImageVector,
    label: String,
    testTag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = homeCardColor(),
        border = BorderStroke(1.dp, homeBorderColor()),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .testTag(testTag)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = homeAccentEmerald(),
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = homeTextPrimary(),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun BackendSyncWarningCard(
    error: String,
    isSyncing: Boolean,
    onRetry: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val bg = if (isDark) Color(0xFF2B2110) else Color(0xFFFFFBEB)
    val border = if (isDark) Color(0xFF78350F) else Color(0xFFFDE68A)
    val titleColor = if (isDark) Color(0xFFFCD34D) else Color(0xFF92400E)
    val bodyColor = if (isDark) Color(0xFFFDE68A) else Color(0xFF78350F)
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = bg,
        border = BorderStroke(1.dp, border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = if (isSyncing) "Syncing Your Account..." else "Connection Taking Longer",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = titleColor
            )
            Text(
                text = if (isSyncing) "Connecting to the server. Please hold on a moment." else error,
                style = MaterialTheme.typography.bodySmall,
                color = bodyColor
            )
            if (isSyncing) {
                LinearProgressIndicator(
                    color = homeAccentEmerald(),
                    trackColor = border,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(3.dp)
                        .clip(RoundedCornerShape(4.dp))
                )
            }
            OutlinedButton(
                onClick = onRetry,
                enabled = !isSyncing,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, titleColor.copy(alpha = 0.45f)),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = titleColor),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("retry_backend_sync_button")
            ) {
                Text(if (isSyncing) "Syncing..." else "Retry Sync", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun VerifyEmailPendingBannerCard(
    email: String,
    isBusy: Boolean,
    onCheckVerification: () -> Unit,
    onResendVerification: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val bg = if (isDark) Color(0xFF1E293B) else Color(0xFFFFFBEB)
    val border = if (isDark) Color(0xFFD97706).copy(alpha = 0.5f) else Color(0xFFFDE68A)
    val accent = if (isDark) Color(0xFFFBBF24) else Color(0xFFB45309)

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = bg,
        border = BorderStroke(1.dp, border),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("home_verify_later_banner")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Filled.MarkEmailUnread, contentDescription = null, tint = accent)
                Text(
                    text = "Verify your email anytime",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = accent
                )
            }
            Text(
                text = if (email.isNotBlank()) "We sent a link to $email. You can keep learning while verifying."
                else "Confirm your email link to keep your account protected.",
                style = MaterialTheme.typography.bodySmall,
                color = homeTextMuted()
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onCheckVerification,
                    enabled = !isBusy,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("home_verify_check_button")
                ) {
                    Text(if (isBusy) "Checking..." else "I Verified")
                }
                OutlinedButton(
                    onClick = onResendVerification,
                    enabled = !isBusy,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("home_verify_resend_button")
                ) {
                    Text("Resend Link")
                }
            }
        }
    }
}

