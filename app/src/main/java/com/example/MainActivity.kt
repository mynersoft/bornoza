package com.example

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.Videocam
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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.englishai.feature.speaking.SentenceLearningScreen
import com.example.core.ads.AdMobManager
import com.example.core.call.CallInviteNotifier
import com.example.core.call.CallNotificationConstants
import com.example.core.chat.ChatMessageNotifier
import com.example.core.chat.ChatNotificationConstants
import com.example.core.chat.ChatNotificationMonitor
import com.example.core.common.UiState
import com.example.core.network.NetworkMonitor
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import com.example.core.reminder.DailySessionReminderPrefs
import com.example.core.reminder.DailySessionReminderScheduler
import com.example.core.wordofday.WordOfTheDayDialog
import com.example.core.wordofday.WordOfTheDayEntry
import com.example.core.wordofday.WordOfTheDayNotificationConstants
import com.example.core.wordofday.WordOfTheDayScheduler
import com.example.core.wordofday.WordOfTheDayStorage
import com.example.core.wordofday.WordOfTheDaySync
import com.example.core.ui.OfflineFloatingBanner
import com.example.core.ui.PermissionPromptDialog
import com.example.core.ui.SystemBarsAppearance
import com.example.core.ui.attemptSilentGoogleAutoSignIn
import com.example.core.ui.isPermissionPermanentlyDenied
import com.example.core.ui.markPermissionRequested
import com.example.core.ui.openAppPermissionSettings
import com.example.data.local.OfflineCoreProvider
import org.json.JSONObject
import com.example.data.repository.AuthRepository
import com.example.data.repository.UserRepository
import com.example.domain.model.AccountStatus
import com.example.domain.model.StudentDashboardData
import com.example.feature.auth.AuthPreferences
import com.example.feature.auth.AuthViewModel
import com.example.feature.auth.EmailVerificationScreen
import com.example.feature.auth.ForgotPasswordScreen
import com.example.feature.auth.LoginScreen
import com.example.feature.auth.RegisterScreen
import com.example.feature.call.CallViewModel
import com.example.feature.call.IncomingCallBanner
import com.example.feature.call.MinimizedCallFloatingWindow
import com.example.feature.call.RandomVideoCallRoute
import com.example.feature.call.VideoCallRoute
import com.example.feature.chat.ChatRoute
import com.example.feature.chat.ChatViewModel
import com.example.feature.community.CommunityRoute
import com.example.feature.community.CommunityViewModel
import com.example.feature.community.StudentPublicProfileRoute
import com.example.feature.courses.student.CoursesRoute
import com.example.feature.dailyplan.DailyPlanRoute
import com.example.feature.dailyplan.DailyPlanViewModel
import com.example.feature.dashboard.AppMainTab
import com.example.feature.dashboard.DashboardScreen
import com.example.feature.dashboard.DashboardViewModel
import com.example.feature.dashboard.DeactivatedAccountScreen
import com.example.feature.dashboard.MainBottomNavBar
import com.example.feature.dashboard.ProfileScreen
import com.example.feature.dashboard.SecuritySettingsScreen
import com.example.feature.dashboard.SessionsScreen
import com.example.feature.dashboard.StudentProfileDashboardScreen
import com.example.feature.dashboard.StudentProfileDashboardViewModel
import com.example.feature.dashboard.StudentSidebarContainer
import com.example.feature.notifications.NotificationsBottomSheet
import com.example.feature.notifications.NotificationsViewModel
import com.example.feature.pattern.PatternViewModel
import com.example.feature.reading.ui.ReadingRoute
import com.example.feature.speaking.SpeakingRoute
import com.example.feature.vocabulary.VocabularyRoute
import com.example.feature.vocabulary.VocabularyViewModel
import com.example.feature.writing.WritingAssistantRoute
import com.example.ui.theme.AppThemeManager
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.resolveIsDarkTheme
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import dagger.hilt.android.AndroidEntryPoint

private object AuthRoutes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val FORGOT_PASSWORD = "forgot_password"
}

private object AppRoutes {
    const val MAIN_TABS = "main_tabs"
    const val PROFILE = "profile"
    const val SESSIONS = "sessions"
    const val SECURITY = "security"
    const val READING = "reading"
    const val COURSES = "courses"
    const val COURSE_DETAIL = "courses/{courseId}"
    const val VIDEO_CALLS = "video_calls"
    const val RANDOM_VIDEO_CALL = "random_video_call"
    const val DAILY_PLAN = "daily_plan"
    const val COMMUNITY = "community"
    const val STUDENT_PROFILE = "student_profile/{username}"
    const val WRITING_ASSISTANT = "writing_assistant"
}

data class ChatDeepLinkTarget(
    val roomId: String,
    val messageId: String? = null
)

data class CallDeepLinkTarget(
    val roomId: String,
    val callerName: String? = null
)

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private var launchedWordOfTheDay by mutableStateOf<WordOfTheDayEntry?>(null)
    private var launchedChatTarget by mutableStateOf<ChatDeepLinkTarget?>(null)
    private var launchedCallTarget by mutableStateOf<CallDeepLinkTarget?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        DailySessionReminderScheduler.scheduleDailyReminder(this)
        WordOfTheDayScheduler.scheduleMorningNotification(this)
        ChatMessageNotifier.ensureChannel(this)
        CallInviteNotifier.ensureChannel(this)
        handleDeepLinkIntents(intent)
        setContent {
            val themeMode by AppThemeManager.observeThemeMode(this).collectAsStateWithLifecycle()
            val appDark = resolveIsDarkTheme(themeMode)
            EnglishAITheme(darkTheme = appDark) {
                EnglishAIApp(
                    appDark = appDark,
                    wordOfTheDayPopup = launchedWordOfTheDay,
                    onDismissWordOfTheDay = { launchedWordOfTheDay = null },
                    chatDeepLinkTarget = launchedChatTarget,
                    onConsumeChatDeepLink = { launchedChatTarget = null },
                    callDeepLinkTarget = launchedCallTarget,
                    onConsumeCallDeepLink = { launchedCallTarget = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleDeepLinkIntents(intent)
    }

    private fun handleDeepLinkIntents(intent: Intent?) {
        handleWordOfTheDayIntent(intent)
        handleChatNotificationIntent(intent)
        handleCallNotificationIntent(intent)
    }

    private fun handleWordOfTheDayIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(WordOfTheDayNotificationConstants.EXTRA_OPEN_WORD_OF_THE_DAY, false) != true) {
            return
        }
        val rawJson = intent.getStringExtra(WordOfTheDayNotificationConstants.EXTRA_WORD_JSON)
        val parsed = rawJson
            ?.let { runCatching { JSONObject(it) }.getOrNull() }
            ?.let { WordOfTheDayEntry.fromJson(it) }
            ?: WordOfTheDayStorage.getCurrentEntry(this)
        if (parsed != null) {
            launchedWordOfTheDay = parsed
        }
        intent.removeExtra(WordOfTheDayNotificationConstants.EXTRA_OPEN_WORD_OF_THE_DAY)
    }

    private fun handleChatNotificationIntent(intent: Intent?) {
        val roomId = intent?.getStringExtra(ChatNotificationConstants.EXTRA_OPEN_CHAT_ROOM_ID)
            ?.takeIf { it.isNotBlank() }
            ?: return
        val messageId = intent.getStringExtra(ChatNotificationConstants.EXTRA_OPEN_CHAT_MESSAGE_ID)
            ?.takeIf { it.isNotBlank() }
        launchedChatTarget = ChatDeepLinkTarget(roomId = roomId, messageId = messageId)
        intent.removeExtra(ChatNotificationConstants.EXTRA_OPEN_CHAT_ROOM_ID)
        intent.removeExtra(ChatNotificationConstants.EXTRA_OPEN_CHAT_MESSAGE_ID)
    }

    private fun handleCallNotificationIntent(intent: Intent?) {
        val roomId = intent?.getStringExtra(CallNotificationConstants.EXTRA_OPEN_CALL_ROOM_ID)
            ?.takeIf { it.isNotBlank() }
            ?: return
        val callerName = intent.getStringExtra(CallNotificationConstants.EXTRA_OPEN_CALL_CALLER_NAME)
            ?.takeIf { it.isNotBlank() }
        launchedCallTarget = CallDeepLinkTarget(roomId = roomId, callerName = callerName)
        intent.removeExtra(CallNotificationConstants.EXTRA_OPEN_CALL_ROOM_ID)
        intent.removeExtra(CallNotificationConstants.EXTRA_OPEN_CALL_CALLER_NAME)
    }
}

@Composable
fun EnglishAIApp(
    appDark: Boolean = isSystemInDarkTheme(),
    wordOfTheDayPopup: WordOfTheDayEntry? = null,
    onDismissWordOfTheDay: () -> Unit = {},
    chatDeepLinkTarget: ChatDeepLinkTarget? = null,
    onConsumeChatDeepLink: () -> Unit = {},
    callDeepLinkTarget: CallDeepLinkTarget? = null,
    onConsumeCallDeepLink: () -> Unit = {}
) {
    val context = LocalContext.current
    val isFirebaseInitialized = remember(context) {
        FirebaseApp.getApps(context).isNotEmpty()
    }
    if (!isFirebaseInitialized) {
        SystemBarsAppearance(lightStatusBars = !appDark, lightNavigationBars = !appDark)
        FirebaseSetupRequiredScreen(
            packageName = context.packageName,
            backendBaseUrl = com.example.core.network.BackendUrlConfig.baseUrl()
        )
        return
    }
    val scope = rememberCoroutineScope()
    val authRepository = remember { AuthRepository(Firebase.auth) }
    val credentialManager = remember(context) { CredentialManager.create(context) }

    val authViewModel: AuthViewModel = viewModel(
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                AuthViewModel(
                    app = app,
                    authRepository = AuthRepository(Firebase.auth),
                    userRepository = UserRepository(db, Firebase.auth)
                )
            }
        }
    )

    val currentUser by authRepository.authStateFlow()
        .collectAsStateWithLifecycle(initialValue = Firebase.auth.currentUser)

    // Counter incremented when user.reload() confirms email verification
    var verificationRefreshTick by remember { mutableIntStateOf(0) }

    // Attempt silent Google auto-sign-in once when unauthenticated
    LaunchedEffect(Unit) {
        if (Firebase.auth.currentUser == null) {
            attemptSilentGoogleAutoSignIn(
                context = context,
                credentialManager = credentialManager,
                scope = scope,
                onTokenReceived = { idToken ->
                    authViewModel.signInWithGoogleToken(idToken)
                },
                onUnauthenticated = { /* Interactive AuthFlow handles sign-in */ }
            )
        }
    }

    val user = currentUser
    val deferredUids by AuthPreferences.observeDeferredUids(context).collectAsStateWithLifecycle()
    val isVerifiedCheck = remember(user, verificationRefreshTick) {
        user != null && !authRepository.requiresEmailVerification(user)
    }
    val isVerificationDeferred = user?.uid?.let { it in deferredUids } == true

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted || DailySessionReminderPrefs.hasNotificationPermission(context)) {
            DailySessionReminderScheduler.scheduleDailyReminder(context)
            DailySessionReminderScheduler.postNotificationIfEligible(context)
            WordOfTheDayScheduler.scheduleMorningNotification(context)
        }
    }

    LaunchedEffect(user?.uid) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !DailySessionReminderPrefs.hasNotificationPermission(context) &&
            !DailySessionReminderPrefs.hasPromptedNotificationPermission(context)
        ) {
            DailySessionReminderPrefs.markNotificationPermissionPrompted(context)
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (user != null) {
            AuthPreferences.saveLastLoginEmail(context, user.email)
            DailySessionReminderPrefs.markLoggedInToday(context)
            WordOfTheDaySync.syncPool(context)
        } else if (DailySessionReminderPrefs.hasNotificationPermission(context)) {
            DailySessionReminderScheduler.postNotificationIfEligible(context)
        }
    }

    if (wordOfTheDayPopup != null) {
        WordOfTheDayDialog(
            entry = wordOfTheDayPopup,
            onDismiss = onDismissWordOfTheDay
        )
    }

    if (user == null) {
        SystemBarsAppearance(lightStatusBars = !appDark, lightNavigationBars = !appDark)
        UnauthenticatedNavGraph(authViewModel = authViewModel)
    } else if (!isVerifiedCheck && !isVerificationDeferred) {
        SystemBarsAppearance(lightStatusBars = !appDark, lightNavigationBars = !appDark)
        val authUiState by authViewModel.uiState.collectAsStateWithLifecycle()
        EmailVerificationScreen(
            userEmail = user.email.orEmpty(),
            uiState = authUiState,
            onCheckVerification = {
                authViewModel.checkVerificationStatus(
                    onVerified = { verificationRefreshTick++ }
                )
            },
            onResendVerification = { authViewModel.resendVerificationEmail() },
            onVerifyLater = { AuthPreferences.setVerificationDeferred(context, user.uid, true) },
            onSignOut = { authViewModel.signOut(credentialManager) }
        )
    } else {
        key(user.uid) {
            AuthenticatedNavGraph(
                appDark = appDark,
                currentUserId = user.uid,
                credentialManager = credentialManager,
                chatDeepLinkTarget = chatDeepLinkTarget,
                onConsumeChatDeepLink = onConsumeChatDeepLink,
                callDeepLinkTarget = callDeepLinkTarget,
                onConsumeCallDeepLink = onConsumeCallDeepLink
            )
        }
    }
}

@Composable
private fun UnauthenticatedNavGraph(
    authViewModel: AuthViewModel
) {
    val navController = rememberNavController()
    val uiState by authViewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        authViewModel.resetTransientLoading()
    }

    NavHost(
        navController = navController,
        startDestination = AuthRoutes.LOGIN
    ) {
        composable(AuthRoutes.LOGIN) {
            LoginScreen(
                uiState = uiState,
                onSignInEmail = { email, password ->
                    authViewModel.signInWithEmail(email, password)
                },
                onGoogleTokenReceived = { idToken ->
                    authViewModel.signInWithGoogleToken(idToken)
                },
                onGoogleLoadingChanged = { loading ->
                    authViewModel.setGoogleLoading(loading)
                },
                onGoogleError = { msg ->
                    authViewModel.showError(msg)
                },
                onNavigateToRegister = {
                    authViewModel.clearBanner()
                    navController.navigate(AuthRoutes.REGISTER)
                },
                onNavigateToForgotPassword = { prefilledEmail ->
                    authViewModel.clearResetConfirmation()
                    val encoded = Uri.encode(prefilledEmail)
                    navController.navigate("${AuthRoutes.FORGOT_PASSWORD}?email=$encoded")
                },
                onClearBanner = { authViewModel.clearBanner() }
            )
        }

        composable(AuthRoutes.REGISTER) {
            RegisterScreen(
                uiState = uiState,
                onRegister = { name, email, password, confirmPassword, level, goal ->
                    authViewModel.registerWithEmail(
                        displayName = name,
                        email = email,
                        password = password,
                        confirmPassword = confirmPassword,
                        learningLevel = level,
                        dailyGoalMinutes = goal
                    )
                },
                onGoogleTokenReceived = { idToken ->
                    authViewModel.signInWithGoogleToken(idToken)
                },
                onGoogleLoadingChanged = { loading ->
                    authViewModel.setGoogleLoading(loading)
                },
                onGoogleError = { msg ->
                    authViewModel.showError(msg)
                },
                onNavigateBack = {
                    authViewModel.clearBanner()
                    navController.popBackStack()
                },
                onClearBanner = { authViewModel.clearBanner() }
            )
        }

        composable(
            route = "${AuthRoutes.FORGOT_PASSWORD}?email={email}",
            arguments = listOf(
                navArgument("email") {
                    type = NavType.StringType
                    defaultValue = ""
                }
            )
        ) { backStackEntry ->
            val initialEmail = backStackEntry.arguments?.getString("email").orEmpty()
            ForgotPasswordScreen(
                initialEmail = initialEmail,
                uiState = uiState,
                onSendResetLink = { email -> authViewModel.sendPasswordReset(email) },
                onNavigateBack = {
                    authViewModel.clearResetConfirmation()
                    navController.popBackStack()
                },
                onClearBanner = { authViewModel.clearBanner() }
            )
        }
    }
}

@Composable
private fun AuthenticatedNavGraph(
    appDark: Boolean,
    currentUserId: String,
    credentialManager: CredentialManager,
    chatDeepLinkTarget: ChatDeepLinkTarget? = null,
    onConsumeChatDeepLink: () -> Unit = {},
    callDeepLinkTarget: CallDeepLinkTarget? = null,
    onConsumeCallDeepLink: () -> Unit = {}
) {
    val context = LocalContext.current
    val navScope = rememberCoroutineScope()
    val dashboardViewModel: DashboardViewModel = viewModel(
        key = currentUserId,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                DashboardViewModel(
                    app = app,
                    userRepository = UserRepository(db, Firebase.auth),
                    authRepository = AuthRepository(Firebase.auth),
                    currentUserId = currentUserId
                )
            }
        }
    )

    val studentDashboardViewModel: StudentProfileDashboardViewModel = viewModel(key = "student_$currentUserId")
    val vocabularyViewModel: VocabularyViewModel = viewModel(key = "vocab_$currentUserId")
    val patternViewModel: PatternViewModel = viewModel(key = "pattern_$currentUserId")
    val chatViewModel: ChatViewModel = viewModel(key = "chat_$currentUserId")
    val callViewModel: CallViewModel = viewModel(key = "call_$currentUserId")
    val notificationsViewModel: NotificationsViewModel = viewModel(key = "notif_$currentUserId")
    val communityViewModel: CommunityViewModel = viewModel(key = "community_$currentUserId")
    val dailyPlanViewModel: DailyPlanViewModel = viewModel(key = "daily_plan_$currentUserId")

    val profileState by dashboardViewModel.profileState.collectAsStateWithLifecycle()
    val sessionsState by dashboardViewModel.sessionsState.collectAsStateWithLifecycle()
    val actionState by dashboardViewModel.actionState.collectAsStateWithLifecycle()
    val studentDashboardState by studentDashboardViewModel.state.collectAsStateWithLifecycle()
    val studentDashboardRefreshing by studentDashboardViewModel.isRefreshing.collectAsStateWithLifecycle()
    val chatLobbyState by chatViewModel.lobby.collectAsStateWithLifecycle()
    val callLobbyState by callViewModel.lobby.collectAsStateWithLifecycle()
    val activeCallState by callViewModel.activeCall.collectAsStateWithLifecycle()
    val activeCallEngine by callViewModel.activeEngine.collectAsStateWithLifecycle()
    val notificationsState by notificationsViewModel.uiState.collectAsStateWithLifecycle()
    var showNotificationsSheet by remember { mutableStateOf(false) }

    val isOnline by remember(context) {
        NetworkMonitor.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = NetworkMonitor.isDeviceOnline(context))
    var wasOffline by remember { mutableStateOf(!isOnline) }

    val loadedProfile = (profileState as? UiState.Success)?.data
    val remoteAvatarUrl = (studentDashboardState as? UiState.Success<StudentDashboardData>)?.data?.user?.photoUrl
    val resolvedAvatarUrl = actionState.avatarUrl ?: remoteAvatarUrl

    val offlineEntryPoint = remember(context) { OfflineCoreProvider.entryPointOrNull(context) }

    LaunchedEffect(currentUserId) {
        offlineEntryPoint?.sessionCleaner()?.onUserAuthenticated(currentUserId)
        offlineEntryPoint?.offlineSyncManager()?.apply {
            schedulePeriodicSync()
            startNetworkReconnectObserver(this@LaunchedEffect)
        }
        dashboardViewModel.hydrateAvatar(context)
        dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
        chatViewModel.loadLobby()
        callViewModel.loadLobby(silent = true)
        notificationsViewModel.refresh(silent = true)
        dailyPlanViewModel.refresh(silent = true)
        communityViewModel.prefetch()
        launch { AdMobManager.refreshRemoteAdConfig(context) }
    }

    LaunchedEffect(remoteAvatarUrl) {
        if (!remoteAvatarUrl.isNullOrBlank()) {
            dashboardViewModel.hydrateAvatar(context, remoteAvatarUrl)
        }
    }

    LaunchedEffect(studentDashboardState) {
        if (studentDashboardState is UiState.Success && actionState.backendSyncError != null) {
            dashboardViewModel.clearBackendSyncError()
        }
    }

    LaunchedEffect(isOnline) {
        if (isOnline && wasOffline) {
            offlineEntryPoint?.offlineSyncManager()?.triggerPendingSyncNow()
            dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
            chatViewModel.loadLobby()
            callViewModel.loadLobby(silent = true)
            studentDashboardViewModel.loadDashboard(silent = true)
            launch { AdMobManager.refreshRemoteAdConfig(context) }
        }
        wasOffline = !isOnline
    }

    val performSignOut: () -> Unit = {
        navScope.launch {
            offlineEntryPoint?.offlineSyncManager()?.cancelUserBackgroundWork()
            if (NetworkMonitor.isDeviceOnline(context)) {
                withTimeoutOrNull(1200L) {
                    ChatNotificationMonitor.unregisterCurrentFcmToken(context)
                }
            } else {
                ChatMessageNotifier.clearAll(context)
            }
            dashboardViewModel.signOut(credentialManager)
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current

    LaunchedEffect(currentUserId, isOnline, lifecycleOwner) {
        if (isOnline) {
            lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                ChatNotificationMonitor.runMonitorLoop(
                    context = context,
                    userId = currentUserId,
                    isOnline = true
                )
            }
        }
    }

    // DashboardViewModel emits cached/fallback profile immediately without blocking startup!

    if (loadedProfile?.safeAccountStatus == AccountStatus.DEACTIVATED) {
        SystemBarsAppearance(lightStatusBars = !appDark, lightNavigationBars = !appDark)
        DeactivatedAccountScreen(
            displayName = loadedProfile.displayName.ifBlank { "Learner" },
            actionState = actionState,
            onReactivate = { dashboardViewModel.reactivateAccount() },
            onSignOut = performSignOut
        )
        return
    }

    val navController = rememberNavController()
    var selectedTab by rememberSaveable { mutableStateOf(AppMainTab.HOME) }
    var patternFullscreen by remember { mutableStateOf(false) }

    var showCallPermissionDialog by remember { mutableStateOf(false) }
    var pendingGlobalCallAction by remember { mutableStateOf<((videoEnabled: Boolean) -> Unit)?>(null) }
    val globalCallPermissionsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val micGranted = result[Manifest.permission.RECORD_AUDIO] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val camGranted = result[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val action = pendingGlobalCallAction
        pendingGlobalCallAction = null
        if (micGranted && action != null) {
            action(camGranted)
        } else if (!micGranted) {
            showCallPermissionDialog = true
        }
    }

    val runWithGlobalCallPermissions: ((videoEnabled: Boolean) -> Unit) -> Unit = { action ->
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (hasMic && hasCam) {
            action(true)
        } else if (!hasMic && isPermissionPermanentlyDenied(context, Manifest.permission.RECORD_AUDIO)) {
            showCallPermissionDialog = true
        } else {
            pendingGlobalCallAction = action
            markPermissionRequested(context, Manifest.permission.RECORD_AUDIO)
            markPermissionRequested(context, Manifest.permission.CAMERA)
            globalCallPermissionsLauncher.launch(
                arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
            )
        }
    }

    LaunchedEffect(chatDeepLinkTarget) {
        val target = chatDeepLinkTarget ?: return@LaunchedEffect
        if (navController.currentDestination?.route != AppRoutes.MAIN_TABS) {
            navController.popBackStack(AppRoutes.MAIN_TABS, inclusive = false)
        }
        dashboardViewModel.clearBanner()
        selectedTab = AppMainTab.CHAT
        chatViewModel.openRoomById(
            roomId = target.roomId,
            highlightMessageId = target.messageId,
            context = context
        )
        onConsumeChatDeepLink()
    }

    LaunchedEffect(callDeepLinkTarget) {
        val target = callDeepLinkTarget ?: return@LaunchedEffect
        dashboardViewModel.clearBanner()
        if (navController.currentDestination?.route != AppRoutes.VIDEO_CALLS) {
            navController.navigate(AppRoutes.VIDEO_CALLS) {
                launchSingleTop = true
            }
        }
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (hasMic) {
            callViewModel.joinRoom(
                context = context,
                roomId = target.roomId,
                videoEnabled = hasCam
            )
        } else {
            callViewModel.refreshIncomingInvites()
        }
        onConsumeCallDeepLink()
    }

    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route ?: AppRoutes.MAIN_TABS
    val isOnCallOrChatRoute = currentRoute == AppRoutes.VIDEO_CALLS ||
        currentRoute == AppRoutes.RANDOM_VIDEO_CALL ||
        (currentRoute == AppRoutes.MAIN_TABS && selectedTab == AppMainTab.CHAT)

    LaunchedEffect(
        currentUserId,
        isOnline,
        lifecycleOwner,
        isOnCallOrChatRoute,
        activeCallState.room?.id,
        activeCallState.isSearchingNextRandom,
        callLobbyState.incomingInvites.isNotEmpty()
    ) {
        if (isOnline && activeCallState.room == null && !activeCallState.isSearchingNextRandom) {
            val pollInterval = when {
                callLobbyState.incomingInvites.isNotEmpty() -> 3_000L
                isOnCallOrChatRoute -> 15_000L
                else -> 45_000L
            }
            lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                if (!isOnCallOrChatRoute && callLobbyState.incomingInvites.isEmpty()) {
                    delay(8_000L)
                }
                while (isActive) {
                    callViewModel.refreshIncomingInvites()
                    delay(pollInterval)
                }
            }
        }
    }
    val density = LocalDensity.current
    val isImeVisible = WindowInsets.ime.getBottom(density) > WindowInsets.navigationBars.getBottom(density)

    val isOnFullCallScreen =
        currentRoute == AppRoutes.VIDEO_CALLS || currentRoute == AppRoutes.RANDOM_VIDEO_CALL
    val (lightStatusBars, lightNavigationBars) = when {
        isOnFullCallScreen &&
            (activeCallState.room != null || activeCallState.isSearchingNextRandom) &&
            !activeCallState.isMinimized -> false to false
        currentRoute == AppRoutes.RANDOM_VIDEO_CALL -> false to false
        currentRoute == AppRoutes.MAIN_TABS && selectedTab == AppMainTab.SPEAKING ->
            (!appDark) to (if (isImeVisible) !appDark else !appDark)
        else ->
            (!appDark) to (!appDark)
    }
    SystemBarsAppearance(
        lightStatusBars = lightStatusBars,
        lightNavigationBars = lightNavigationBars
    )

    val activeChatRoomsCount = remember(chatLobbyState.groupRooms, chatLobbyState.directRooms) {
        (chatLobbyState.groupRooms + chatLobbyState.directRooms).count { it.onlineCount > 0 }
    }

    val sharedBottomBar: @Composable () -> Unit = {
        MainBottomNavBar(
            selectedTab = selectedTab,
            chatBadgeCount = activeChatRoomsCount,
            onSelectTab = { tab ->
                dashboardViewModel.clearBanner()
                selectedTab = tab
                if (tab == AppMainTab.PROGRESS) {
                    studentDashboardViewModel.loadDashboard(silent = true)
                }
            }
        )
    }

    Box(modifier = Modifier.fillMaxSize()) {
    NavHost(
        navController = navController,
        startDestination = AppRoutes.MAIN_TABS
    ) {
        composable(AppRoutes.MAIN_TABS) {
            BackHandler(enabled = selectedTab != AppMainTab.HOME && !patternFullscreen) {
                selectedTab = AppMainTab.HOME
            }

            val studentSuccessData = (studentDashboardState as? UiState.Success<StudentDashboardData>)?.data
            val sidebarPlanLabel = studentSuccessData?.user?.planLabel?.takeIf { it.isNotBlank() } ?: "Free"
            val sidebarStreakDays = (loadedProfile?.streakDays ?: 1L).toInt().coerceAtLeast(1)
            val sidebarCurrentDay = (loadedProfile?.currentDay ?: 1L).toInt().coerceIn(1, 60)
            val sidebarDailyGoalMin = (loadedProfile?.dailyGoalMinutes ?: 20L).toInt()
            val sidebarActiveSessions = (sessionsState as? UiState.Success)?.data
                ?.count { it.activeSession } ?: 1

            StudentSidebarContainer(
                selectedTab = selectedTab,
                displayName = loadedProfile?.displayName?.takeIf { it.isNotBlank() } ?: "Learner",
                email = loadedProfile?.email?.ifBlank { dashboardViewModel.currentEmail() }
                    ?: dashboardViewModel.currentEmail(),
                avatarUrl = resolvedAvatarUrl,
                level = loadedProfile?.safeLevel?.displayName ?: "Beginner",
                planLabel = sidebarPlanLabel,
                streakDays = sidebarStreakDays,
                currentDay = sidebarCurrentDay,
                dailyGoalMin = sidebarDailyGoalMin,
                activeSessionsCount = sidebarActiveSessions,
                activeChatRoomsCount = activeChatRoomsCount,
                gesturesEnabled = !patternFullscreen &&
                    (selectedTab == AppMainTab.HOME || selectedTab == AppMainTab.PROGRESS),
                onSelectTab = { tab ->
                    dashboardViewModel.clearBanner()
                    selectedTab = tab
                    if (tab == AppMainTab.PROGRESS) {
                        studentDashboardViewModel.loadDashboard(silent = true)
                    }
                },
                onOpenDailyPlan = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.DAILY_PLAN)
                },
                onOpenCommunity = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.COMMUNITY)
                },
                onOpenWritingAssistant = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.WRITING_ASSISTANT)
                },
                onOpenReading = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.READING)
                },
                onOpenCourses = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.COURSES)
                },
                onOpenVideoCalls = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.VIDEO_CALLS)
                },
                onOpenRandomVideoCalls = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.RANDOM_VIDEO_CALL)
                },
                onOpenProfile = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.PROFILE)
                },
                onOpenSessions = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.SESSIONS)
                },
                onOpenSecurity = {
                    dashboardViewModel.clearBanner()
                    navController.navigate(AppRoutes.SECURITY)
                },
                onSignOut = performSignOut
            ) { openDrawer, isWideScreen ->
                val effectiveBottomBar: @Composable () -> Unit =
                    if (isWideScreen) ({}) else sharedBottomBar

                Box(modifier = Modifier.fillMaxSize()) {
                    when (selectedTab) {
                        AppMainTab.HOME -> {
                            DashboardScreen(
                                profileState = profileState,
                                sessionsState = sessionsState,
                                fallbackEmail = dashboardViewModel.currentEmail(),
                                isEmailVerified = dashboardViewModel.isEmailVerified(),
                                actionState = actionState,
                                bottomBar = effectiveBottomBar,
                                isOnline = isOnline,
                                showMenuButton = !isWideScreen,
                                unreadNotificationCount = notificationsState.unreadCount,
                                hasPasswordProvider = dashboardViewModel.hasPasswordProvider(),
                                onOpenNotifications = {
                                    notificationsViewModel.refresh(silent = false)
                                    showNotificationsSheet = true
                                },
                                onCheckVerification = {
                                    dashboardViewModel.checkEmailVerificationStatus()
                                },
                                onResendVerification = {
                                    dashboardViewModel.resendVerificationEmail()
                                },
                                onOpenMenu = openDrawer,
                                onOpenProfile = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.PROFILE)
                                },
                                onOpenSessions = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.SESSIONS)
                                },
                                onOpenSecurity = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.SECURITY)
                                },
                                onOpenDailyPlan = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.DAILY_PLAN)
                                },
                                onOpenCommunity = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.COMMUNITY)
                                },
                                onOpenWritingAssistant = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.WRITING_ASSISTANT)
                                },
                                onOpenSpeaking = {
                                    dashboardViewModel.clearBanner()
                                    selectedTab = AppMainTab.SPEAKING
                                },
                                onOpenSentenceLearning = {
                                    dashboardViewModel.clearBanner()
                                    selectedTab = AppMainTab.PATTERNS
                                },
                                onOpenVocabulary = {
                                    dashboardViewModel.clearBanner()
                                    selectedTab = AppMainTab.VOCABULARY
                                },
                                onOpenReading = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.READING)
                                },
                                onOpenCourses = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.COURSES)
                                },
                                onOpenChat = {
                                    dashboardViewModel.clearBanner()
                                    selectedTab = AppMainTab.CHAT
                                },
                                onOpenVideoCalls = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.VIDEO_CALLS)
                                },
                                onOpenRandomVideoCalls = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.RANDOM_VIDEO_CALL)
                                },
                                onOpenProgress = {
                                    dashboardViewModel.clearBanner()
                                    studentDashboardViewModel.loadDashboard(silent = true)
                                    selectedTab = AppMainTab.PROGRESS
                                },
                                onRetryBackendSync = {
                                    dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
                                },
                                onSignOut = performSignOut
                            )
                        }

                        AppMainTab.VOCABULARY -> {
                            VocabularyRoute(
                                vm = vocabularyViewModel,
                                bottomBar = effectiveBottomBar,
                                onBack = { selectedTab = AppMainTab.HOME }
                            )
                        }

                        AppMainTab.PATTERNS -> {
                            SentenceLearningScreen(
                                viewModel = patternViewModel,
                                bottomBar = if (patternFullscreen) ({}) else effectiveBottomBar,
                                onFullscreenModeChanged = { patternFullscreen = it },
                                onBack = { selectedTab = AppMainTab.HOME }
                            )
                        }

                        AppMainTab.SPEAKING -> {
                            SpeakingRoute(
                                level = loadedProfile?.safeLevel?.name ?: "Beginner",
                                bottomBar = effectiveBottomBar,
                                onBack = { selectedTab = AppMainTab.HOME }
                            )
                        }

                        AppMainTab.CHAT -> {
                            ChatRoute(
                                vm = chatViewModel,
                                bottomBar = effectiveBottomBar,
                                onOpenVideoCalls = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.VIDEO_CALLS)
                                },
                                onStartDirectVideoCall = { peerUserId ->
                                    runWithGlobalCallPermissions { videoEnabled ->
                                        callViewModel.startDirectCall(
                                            context = context,
                                            targetUserId = peerUserId,
                                            videoEnabled = videoEnabled
                                        )
                                        navController.navigate(AppRoutes.VIDEO_CALLS) {
                                            launchSingleTop = true
                                        }
                                    }
                                },
                                onBack = { selectedTab = AppMainTab.HOME }
                            )
                        }

                        AppMainTab.PROGRESS -> {
                            StudentProfileDashboardScreen(
                                state = studentDashboardState,
                                isRefreshing = studentDashboardRefreshing,
                                fallbackName = loadedProfile?.displayName ?: "Learner",
                                fallbackEmail = loadedProfile?.email ?: dashboardViewModel.currentEmail(),
                                fallbackAvatarUrl = resolvedAvatarUrl,
                                bottomBar = effectiveBottomBar,
                                isOnline = isOnline,
                                showMenuButton = !isWideScreen,
                                onOpenMenu = openDrawer,
                                onRefresh = { studentDashboardViewModel.loadDashboard(silent = false) },
                                onBackToHome = { selectedTab = AppMainTab.HOME },
                                onNavigateRoute = { route ->
                                    when (route.lowercase()) {
                                        "vocabulary", "vocab" -> selectedTab = AppMainTab.VOCABULARY
                                        "patterns", "spoken" -> selectedTab = AppMainTab.PATTERNS
                                        "speaking", "speak" -> selectedTab = AppMainTab.SPEAKING
                                        "chat", "group" -> selectedTab = AppMainTab.CHAT
                                        "reading" -> navController.navigate(AppRoutes.READING)
                                        "courses", "course" -> navController.navigate(AppRoutes.COURSES)
                                        "calls", "video_calls", "video" -> navController.navigate(AppRoutes.VIDEO_CALLS)
                                        else -> selectedTab = AppMainTab.HOME
                                    }
                                },
                                onOpenProfile = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.PROFILE)
                                },
                                onOpenSessions = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.SESSIONS)
                                },
                                onOpenSecurity = {
                                    dashboardViewModel.clearBanner()
                                    navController.navigate(AppRoutes.SECURITY)
                                },
                                onSignOut = performSignOut,
                                onOpenCourseDetail = { courseId ->
                                    dashboardViewModel.clearBanner()
                                    if (courseId.isBlank()) {
                                        navController.navigate(AppRoutes.COURSES)
                                    } else {
                                        navController.navigate("courses/$courseId")
                                    }
                                }
                            )
                        }
                    }

                    OfflineFloatingBanner(
                        visible = !isOnline && selectedTab != AppMainTab.HOME,
                        isReconnecting = actionState.isSyncingBackend,
                        onRetry = {
                            if (NetworkMonitor.isDeviceOnline(context)) {
                                dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
                                chatViewModel.loadLobby()
                                studentDashboardViewModel.loadDashboard(silent = true)
                            }
                        },
                        modifier = Modifier.align(Alignment.TopCenter)
                    )
                }
            }
        }

        composable(AppRoutes.READING) {
            Box(modifier = Modifier.fillMaxSize()) {
                ReadingRoute(
                    onBack = { navController.popBackStack() }
                )
                OfflineFloatingBanner(
                    visible = !isOnline,
                    isReconnecting = actionState.isSyncingBackend,
                    onRetry = {
                        if (NetworkMonitor.isDeviceOnline(context)) {
                            dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
                        }
                    },
                    modifier = Modifier.align(Alignment.TopCenter)
                )
            }
        }

        composable(AppRoutes.COURSES) {
            Box(modifier = Modifier.fillMaxSize()) {
                CoursesRoute(
                    onBack = { navController.popBackStack() }
                )
                OfflineFloatingBanner(
                    visible = !isOnline,
                    isReconnecting = actionState.isSyncingBackend,
                    onRetry = {
                        if (NetworkMonitor.isDeviceOnline(context)) {
                            dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
                        }
                    },
                    modifier = Modifier.align(Alignment.TopCenter)
                )
            }
        }

        composable(AppRoutes.COURSE_DETAIL) { backStackEntry ->
            val courseId = backStackEntry.arguments?.getString("courseId")
            Box(modifier = Modifier.fillMaxSize()) {
                CoursesRoute(
                    initialCourseId = courseId,
                    onBack = { navController.popBackStack() }
                )
                OfflineFloatingBanner(
                    visible = !isOnline,
                    isReconnecting = actionState.isSyncingBackend,
                    onRetry = {
                        if (NetworkMonitor.isDeviceOnline(context)) {
                            dashboardViewModel.syncBackendUser(preferredName = loadedProfile?.displayName)
                        }
                    },
                    modifier = Modifier.align(Alignment.TopCenter)
                )
            }
        }

        composable(AppRoutes.VIDEO_CALLS) {
            Box(modifier = Modifier.fillMaxSize()) {
                VideoCallRoute(
                    callViewModel = callViewModel,
                    onOpenRandomVideoCall = {
                        navController.navigate(AppRoutes.RANDOM_VIDEO_CALL) {
                            launchSingleTop = true
                        }
                    },
                    onBack = { navController.popBackStack() }
                )
                OfflineFloatingBanner(
                    visible = !isOnline && activeCallState.room == null && !activeCallState.isSearchingNextRandom,
                    isReconnecting = actionState.isSyncingBackend,
                    onRetry = {
                        if (NetworkMonitor.isDeviceOnline(context)) {
                            callViewModel.loadLobby(silent = false)
                        }
                    },
                    modifier = Modifier.align(Alignment.TopCenter)
                )
            }
        }

        composable(AppRoutes.RANDOM_VIDEO_CALL) {
            Box(modifier = Modifier.fillMaxSize()) {
                RandomVideoCallRoute(
                    callViewModel = callViewModel,
                    onOpenAllVideoRooms = {
                        navController.navigate(AppRoutes.VIDEO_CALLS) {
                            launchSingleTop = true
                        }
                    },
                    onBack = { navController.popBackStack() }
                )
                OfflineFloatingBanner(
                    visible = !isOnline && activeCallState.room == null && !activeCallState.isSearchingNextRandom,
                    isReconnecting = actionState.isSyncingBackend,
                    onRetry = {
                        if (NetworkMonitor.isDeviceOnline(context)) {
                            callViewModel.refreshRandomAvailability(searching = false)
                        }
                    },
                    modifier = Modifier.align(Alignment.TopCenter)
                )
            }
        }

        composable(AppRoutes.DAILY_PLAN) {
            DailyPlanRoute(
                vm = dailyPlanViewModel,
                onOpenSpeakingTab = {
                    selectedTab = AppMainTab.SPEAKING
                    navController.popBackStack(AppRoutes.MAIN_TABS, inclusive = false)
                },
                onOpenProfile = { navController.navigate(AppRoutes.PROFILE) },
                onBack = { navController.popBackStack() }
            )
        }

        composable(AppRoutes.COMMUNITY) {
            CommunityRoute(
                vm = communityViewModel,
                onOpenPublicProfile = { username ->
                    val encoded = Uri.encode(username.trim().removePrefix("@").lowercase())
                    navController.navigate("student_profile/$encoded")
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable(
            route = AppRoutes.STUDENT_PROFILE,
            arguments = listOf(navArgument("username") { type = NavType.StringType })
        ) { backStackEntry ->
            val username = backStackEntry.arguments?.getString("username").orEmpty()
            StudentPublicProfileRoute(
                username = username,
                vm = communityViewModel,
                onBack = { navController.popBackStack() }
            )
        }

        composable(AppRoutes.WRITING_ASSISTANT) {
            WritingAssistantRoute(
                onBack = { navController.popBackStack() }
            )
        }

        composable(AppRoutes.PROFILE) {
            ProfileScreen(
                profile = loadedProfile,
                actionState = actionState,
                avatarUrl = resolvedAvatarUrl,
                fallbackEmail = loadedProfile?.email ?: dashboardViewModel.currentEmail(),
                onUploadAvatar = { uri ->
                    dashboardViewModel.uploadAvatar(context, uri) {
                        studentDashboardViewModel.loadDashboard(silent = true)
                    }
                },
                onRemoveAvatar = {
                    dashboardViewModel.removeAvatar(context) {
                        studentDashboardViewModel.loadDashboard(silent = true)
                    }
                },
                onSave = { name, level, goal, bangla, username ->
                    dashboardViewModel.updateProfile(name, level, goal, bangla, username)
                },
                onViewPublicProfile = { username ->
                    val encoded = Uri.encode(username.trim().removePrefix("@").lowercase())
                    navController.navigate("student_profile/$encoded")
                },
                onNavigateBack = {
                    dashboardViewModel.clearBanner()
                    navController.popBackStack()
                },
                onClearBanner = { dashboardViewModel.clearBanner() }
            )
        }

        composable(AppRoutes.SESSIONS) {
            SessionsScreen(
                sessionsState = sessionsState,
                currentSessionId = dashboardViewModel.currentSessionId,
                actionState = actionState,
                onRevokeSession = { sessionId ->
                    dashboardViewModel.revokeSession(sessionId)
                },
                onNavigateBack = {
                    dashboardViewModel.clearBanner()
                    navController.popBackStack()
                }
            )
        }

        composable(AppRoutes.SECURITY) {
            SecuritySettingsScreen(
                email = dashboardViewModel.currentEmail(),
                isEmailVerified = dashboardViewModel.isEmailVerified(),
                hasPasswordProvider = dashboardViewModel.hasPasswordProvider(),
                actionState = actionState,
                onChangePassword = { curr, newPw, confirm ->
                    dashboardViewModel.changePassword(curr, newPw, confirm)
                },
                onSendResetEmail = { dashboardViewModel.sendPasswordResetEmailToSelf() },
                onDeactivateAccount = { dashboardViewModel.deactivateAccount(credentialManager) },
                onDeleteWithPassword = { pw ->
                    dashboardViewModel.deleteAccountWithPassword(pw, credentialManager)
                },
                onDeleteWithGoogleToken = { token ->
                    dashboardViewModel.deleteAccountWithGoogleToken(token, credentialManager)
                },
                onAuthError = { msg ->
                    dashboardViewModel.showError(msg)
                },
                onSignOut = performSignOut,
                onCheckVerification = {
                    dashboardViewModel.checkEmailVerificationStatus()
                },
                onResendVerification = {
                    dashboardViewModel.resendVerificationEmail()
                },
                onNavigateBack = {
                    dashboardViewModel.clearBanner()
                    navController.popBackStack()
                },
                onClearBanner = { dashboardViewModel.clearBanner() }
            )
        }
    }

        val targetCallRoute = if (
            activeCallState.isRandomSession ||
            activeCallState.isSearchingNextRandom ||
            activeCallState.room?.effectiveRandom == true
        ) {
            AppRoutes.RANDOM_VIDEO_CALL
        } else {
            AppRoutes.VIDEO_CALLS
        }

        val incomingInvite = callLobbyState.incomingInvites.firstOrNull()
        if (incomingInvite != null && activeCallState.room == null && !activeCallState.isSearchingNextRandom) {
            IncomingCallBanner(
                invite = incomingInvite,
                busy = callLobbyState.busy,
                onAccept = {
                    runWithGlobalCallPermissions { videoEnabled ->
                        callViewModel.acceptIncomingInvite(
                            context = context,
                            room = incomingInvite,
                            videoEnabled = videoEnabled
                        )
                        val destRoute = if (incomingInvite.effectiveRandom) {
                            AppRoutes.RANDOM_VIDEO_CALL
                        } else {
                            AppRoutes.VIDEO_CALLS
                        }
                        if (currentRoute != destRoute) {
                            navController.navigate(destRoute) {
                                launchSingleTop = true
                            }
                        }
                    }
                },
                onDecline = {
                    callViewModel.declineIncomingInvite(context, incomingInvite.id)
                },
                modifier = Modifier.align(Alignment.TopCenter)
            )
        }

        val showMinimizedPiP = (activeCallState.room != null || activeCallState.isSearchingNextRandom) &&
            (activeCallState.isMinimized || !isOnFullCallScreen)
        if (showMinimizedPiP) {
            MinimizedCallFloatingWindow(
                state = activeCallState,
                engine = activeCallEngine,
                onRestoreCall = {
                    callViewModel.restoreCall()
                    if (!isOnFullCallScreen) {
                        navController.navigate(targetCallRoute) {
                            launchSingleTop = true
                        }
                    }
                },
                onToggleMic = { callViewModel.toggleMic() },
                onEndCall = { callViewModel.leaveActiveCall(false) }
            )
        }

        if (showCallPermissionDialog) {
            PermissionPromptDialog(
                title = "Microphone & Camera Required",
                message = "Video calls require microphone (and optional camera) access. Please allow them in App Settings to answer or start calls.",
                icon = Icons.Filled.Videocam,
                onAllow = {
                    showCallPermissionDialog = false
                    openAppPermissionSettings(context)
                },
                onCancel = { showCallPermissionDialog = false }
            )
        }

        NotificationsBottomSheet(
            visible = showNotificationsSheet,
            state = notificationsState,
            onDismiss = { showNotificationsSheet = false },
            onRefresh = { notificationsViewModel.refresh(silent = false) },
            onMarkAllRead = { notificationsViewModel.markAllRead() },
            onDeleteNotification = { id -> notificationsViewModel.deleteNotification(id) },
            onClickNotification = { item ->
                if (!item.isRead) notificationsViewModel.markRead(item.id)
                showNotificationsSheet = false
                val route = item.actionRoute.trim().lowercase().removePrefix("/")
                when {
                    route.startsWith("u/") -> {
                        val uname = Uri.encode(route.removePrefix("u/"))
                        navController.navigate("student_profile/$uname")
                    }
                    route.contains("daily-plan") || route.contains("daily_plan") -> {
                        navController.navigate(AppRoutes.DAILY_PLAN)
                    }
                    route.contains("community") -> {
                        navController.navigate(AppRoutes.COMMUNITY)
                    }
                    route.contains("writing") -> {
                        navController.navigate(AppRoutes.WRITING_ASSISTANT)
                    }
                    route.contains("vocab") -> {
                        selectedTab = AppMainTab.VOCABULARY
                    }
                    route.contains("pattern") || route.contains("spoken") -> {
                        selectedTab = AppMainTab.PATTERNS
                    }
                    route.contains("speak") -> {
                        selectedTab = AppMainTab.SPEAKING
                    }
                    route.contains("read") -> {
                        navController.navigate(AppRoutes.READING)
                    }
                    route.contains("course") -> {
                        navController.navigate(AppRoutes.COURSES)
                    }
                    route.contains("chat") -> {
                        selectedTab = AppMainTab.CHAT
                    }
                    route.contains("random") -> {
                        navController.navigate(AppRoutes.RANDOM_VIDEO_CALL)
                    }
                    route.contains("call") || route.contains("video") -> {
                        navController.navigate(AppRoutes.VIDEO_CALLS)
                    }
                    route.contains("progress") || route.contains("dashboard") -> {
                        selectedTab = AppMainTab.PROGRESS
                    }
                }
            }
        )
    }
}

@Composable
private fun FirebaseSetupRequiredScreen(
    packageName: String,
    backendBaseUrl: String
) {
    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                tonalElevation = 2.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.CloudOff,
                        contentDescription = "Firebase configuration missing",
                        tint = MaterialTheme.colorScheme.error,
                        modifier = Modifier.size(44.dp)
                    )
                    Text(
                        text = "Firebase Configuration Missing",
                        style = MaterialTheme.typography.titleLarge
                    )
                    Text(
                        text = "This build does not include app/google-services.json, so authentication and cloud sync are disabled.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "Package: $packageName\nBackend: $backendBaseUrl",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }
    }
}
