package com.example.feature.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.core.ui.StudentAvatarImage

private val PurchasePaidFg = Color(0xFF34D399)
private val PurchasePaidBg = Color(0xFF133A29)
private val PurchasePendingFg = Color(0xFFFBBF24)
private val PurchasePendingBg = Color(0xFF3E2B0D)
private val PurchaseFailedFg = Color(0xFFFCA5A5)
private val PurchaseFailedBg = Color(0xFF451A1A)
private val PurchaseCancelledFg = Color(0xFFCBD5E1)
private val PurchaseCancelledBg = Color(0xFF272D38)
private val PurchaseCyan = Color(0xFF22D3EE)

@Composable
fun AdminPurchasesPanel(
    state: AdminPurchasesUiState,
    onSearchQueryChange: (String) -> Unit,
    onStatusFilterChange: (String) -> Unit,
    onCourseFilterChange: (String) -> Unit,
    onPageChange: (Int) -> Unit,
    onOpenPurchaseDetail: (AdminPurchaseItem) -> Unit,
    onDismissDetail: () -> Unit,
    onPerformAction: (purchaseId: String, action: String, note: String, bankTranId: String) -> Unit,
    onOpenManualGrant: () -> Unit,
    onDismissManualGrant: () -> Unit,
    onSubmitManualGrant: (studentEmailOrId: String, courseId: String, amount: Double?, paymentMethod: String, note: String) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .widthIn(max = 600.dp)
            .fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header + Manual Grant Action
        item {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(PurchasePaidBg),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Payments,
                            contentDescription = null,
                            tint = PurchasePaidFg
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Course Sales & Orders",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${state.summary.totalOrders} total · ${state.summary.paidCount} paid · ${state.summary.pendingCount} pending",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Button(
                        onClick = onOpenManualGrant,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_purchases_grant_button")
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Grant")
                    }
                }
            }
        }

        // Revenue KPIs
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    PurchaseKpiCard(
                        value = AdminPurchaseRules.formatMoney(state.summary.totalRevenue, state.summary.currency),
                        label = "Total Revenue",
                        sublabel = "${state.summary.paidCount} paid orders",
                        accent = PurchasePaidFg,
                        modifier = Modifier.weight(1f)
                    )
                    PurchaseKpiCard(
                        value = AdminPurchaseRules.formatMoney(state.summary.monthRevenue, state.summary.currency),
                        label = "This Month",
                        sublabel = "Today ${AdminPurchaseRules.formatMoney(state.summary.todayRevenue, state.summary.currency)}",
                        accent = PurchaseCyan,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    PurchaseKpiCard(
                        value = state.summary.pendingCount.toString(),
                        label = "Pending",
                        sublabel = "Awaiting callback",
                        accent = PurchasePendingFg,
                        modifier = Modifier.weight(1f)
                    )
                    PurchaseKpiCard(
                        value = (state.summary.failedCount + state.summary.cancelledCount).toString(),
                        label = "Failed / Cancelled",
                        sublabel = "${state.summary.failedCount} failed · ${state.summary.cancelledCount} cancel",
                        accent = PurchaseFailedFg,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Top courses quick filter chips
        if (state.summary.topCourses.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Top Selling Courses",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (state.courseFilterId.isNotBlank()) {
                            TextButton(
                                onClick = { onCourseFilterChange(state.courseFilterId) },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Text("Clear Course Filter")
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.summary.topCourses.forEach { tc ->
                            FilterChip(
                                selected = state.courseFilterId == tc.courseId,
                                onClick = { onCourseFilterChange(tc.courseId) },
                                label = {
                                    Text(
                                        text = "${tc.courseTitle} (${tc.salesCount} · ${AdminPurchaseRules.formatMoney(tc.revenue, state.summary.currency)})",
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                },
                                modifier = Modifier.testTag("admin_purchases_course_chip_${tc.courseId}")
                            )
                        }
                    }
                }
            }
        }

        // Search box
        item {
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = onSearchQueryChange,
                placeholder = { Text("Search by tran ID, student, email, course...") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                trailingIcon = {
                    if (state.searchQuery.isNotBlank()) {
                        IconButton(
                            onClick = { onSearchQueryChange("") },
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = "Clear search")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("admin_purchases_search_input")
            )
        }

        // Status filter chips
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                AdminPurchaseRules.STATUS_FILTERS.forEach { (key, label) ->
                    FilterChip(
                        selected = state.statusFilter == key,
                        onClick = { onStatusFilterChange(key) },
                        label = { Text(label) },
                        modifier = Modifier.testTag("admin_purchases_status_filter_$key")
                    )
                }
            }
        }

        // Purchase list / loading / empty state
        when {
            state.loading && state.items.isEmpty() -> {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 48.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                }
            }

            state.items.isEmpty() -> {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(28.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.ReceiptLong,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(40.dp)
                            )
                            Text(
                                text = "No course purchases found",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Course checkout orders will appear here, or tap Grant to unlock a course manually.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            else -> {
                items(state.items, key = { it.purchaseId }) { item ->
                    AdminPurchaseRowCard(
                        item = item,
                        onClick = { onOpenPurchaseDetail(item) }
                    )
                }
            }
        }

        // Pagination footer
        if (state.totalPages > 1) {
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp, bottom = 24.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(
                        onClick = { onPageChange((state.page - 1).coerceAtLeast(1)) },
                        enabled = !state.loading && state.page > 1,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_purchases_prev_page")
                    ) {
                        Text("Previous")
                    }
                    Text(
                        text = "Page ${state.page} of ${state.totalPages} (${state.total})",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(
                        onClick = { onPageChange((state.page + 1).coerceAtMost(state.totalPages)) },
                        enabled = !state.loading && state.page < state.totalPages,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_purchases_next_page")
                    ) {
                        Text("Next")
                    }
                }
            }
        }
    }

    state.selectedPurchase?.let { purchase ->
        AdminPurchaseDetailDialog(
            item = purchase,
            submitting = state.submittingAction,
            onDismiss = onDismissDetail,
            onPerformAction = { action, note, bankTranId ->
                onPerformAction(purchase.purchaseId, action, note, bankTranId)
            }
        )
    }

    if (state.showManualGrantDialog) {
        AdminManualPurchaseGrantDialog(
            courses = state.courses,
            submitting = state.submittingAction,
            onDismiss = onDismissManualGrant,
            onSubmit = onSubmitManualGrant
        )
    }
}

@Composable
private fun PurchaseKpiCard(
    value: String,
    label: String,
    sublabel: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = accent.copy(alpha = 0.08f),
        border = BorderStroke(1.dp, accent.copy(alpha = 0.24f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = accent,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1
            )
            Text(
                text = sublabel,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun AdminPurchaseRowCard(
    item: AdminPurchaseItem,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .testTag("admin_purchase_card_${item.purchaseId}")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                StudentAvatarImage(
                    photoUrl = item.studentPhotoUrl,
                    contentDescription = "${item.studentName} avatar",
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.studentName,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (item.studentEmail.isNotBlank()) {
                        Text(
                            text = item.studentEmail,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = AdminPurchaseRules.formatMoney(item.amount, item.currency),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (item.status == "paid") PurchasePaidFg else MaterialTheme.colorScheme.onSurface
                    )
                    PurchaseStatusBadge(status = item.status)
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = item.courseTitle,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${AdminPurchaseRules.gatewayLabel(item.gateway, item.cardIssuer, item.cardType)} · ${AdminPurchaseRules.formatTimestamp(item.paidAt ?: item.createdAt)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Tran: ${item.tranId}",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                    contentDescription = "Inspect order",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (item.failureReason.isNotBlank() && item.status != "paid") {
                Text(
                    text = item.failureReason,
                    style = MaterialTheme.typography.labelSmall,
                    color = PurchaseFailedFg,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
fun PurchaseStatusBadge(status: String) {
    val (bg, fg) = when (status.lowercase()) {
        "paid" -> PurchasePaidBg to PurchasePaidFg
        "pending" -> PurchasePendingBg to PurchasePendingFg
        "cancelled" -> PurchaseCancelledBg to PurchaseCancelledFg
        else -> PurchaseFailedBg to PurchaseFailedFg
    }
    Surface(shape = RoundedCornerShape(8.dp), color = bg) {
        Text(
            text = AdminPurchaseRules.statusLabel(status),
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
        )
    }
}
