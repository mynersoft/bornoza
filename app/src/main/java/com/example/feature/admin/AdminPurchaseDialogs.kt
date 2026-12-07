package com.example.feature.admin

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
fun AdminPurchaseDetailDialog(
    item: AdminPurchaseItem,
    submitting: Boolean,
    onDismiss: () -> Unit,
    onPerformAction: (action: String, note: String, bankTranId: String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    var adminNote by remember(item.purchaseId) { mutableStateOf(item.adminNote) }
    var bankTranInput by remember(item.purchaseId) { mutableStateOf(item.bankTranId) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Order Details",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                PurchaseStatusBadge(status = item.status)
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 440.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = item.courseTitle,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "${item.studentName}${if (item.studentEmail.isNotBlank()) " · ${item.studentEmail}" else ""}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        PurchaseDetailFieldRow(
                            label = "Amount",
                            value = AdminPurchaseRules.formatMoney(item.amount, item.currency)
                        )
                        PurchaseDetailFieldRow(
                            label = "Method",
                            value = AdminPurchaseRules.gatewayLabel(item.gateway, item.cardIssuer, item.cardType)
                        )
                        PurchaseDetailCopyRow(
                            label = "Tran ID",
                            value = item.tranId,
                            onCopy = {
                                clipboard.setText(AnnotatedString(item.tranId))
                                Toast.makeText(context, "Transaction ID copied", Toast.LENGTH_SHORT).show()
                            }
                        )
                        if (item.bankTranId.isNotBlank()) {
                            PurchaseDetailCopyRow(
                                label = "Bank Ref",
                                value = item.bankTranId,
                                onCopy = {
                                    clipboard.setText(AnnotatedString(item.bankTranId))
                                    Toast.makeText(context, "Bank reference copied", Toast.LENGTH_SHORT).show()
                                }
                            )
                        }
                        if (item.valId.isNotBlank()) {
                            PurchaseDetailFieldRow(label = "Val ID", value = item.valId)
                        }
                        PurchaseDetailFieldRow(
                            label = "Created",
                            value = AdminPurchaseRules.formatTimestamp(item.createdAt)
                        )
                        if (!item.paidAt.isNullOrBlank()) {
                            PurchaseDetailFieldRow(
                                label = "Paid At",
                                value = AdminPurchaseRules.formatTimestamp(item.paidAt)
                            )
                        }
                        if (item.failureReason.isNotBlank()) {
                            PurchaseDetailFieldRow(label = "Failure", value = item.failureReason)
                        }
                    }
                }

                if (item.status != "paid") {
                    HorizontalDivider()
                    Text(
                        text = "Admin Actions",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold
                    )
                    OutlinedTextField(
                        value = bankTranInput,
                        onValueChange = { bankTranInput = it },
                        label = { Text("Bank / bKash Ref (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = adminNote,
                        onValueChange = { adminNote = it },
                        label = { Text("Admin Note (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (item.valId.isNotBlank()) {
                        OutlinedButton(
                            onClick = { onPerformAction("reverify", adminNote, bankTranInput) },
                            enabled = !submitting,
                            modifier = Modifier
                                .fillMaxWidth()
                                .minimumInteractiveComponentSize()
                                .testTag("admin_purchase_reverify_button")
                        ) {
                            Icon(Icons.Filled.Verified, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Re-verify with SSLCOMMERZ")
                        }
                    }

                    Button(
                        onClick = { onPerformAction("mark_paid", adminNote, bankTranInput) },
                        enabled = !submitting,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF10B981),
                            contentColor = Color(0xFF042F1E)
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .testTag("admin_purchase_mark_paid_button")
                    ) {
                        if (submitting) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(6.dp))
                        } else {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                        }
                        Text("Mark as Paid & Unlock Course", fontWeight = FontWeight.Bold)
                    }

                    if (item.status != "cancelled") {
                        OutlinedButton(
                            onClick = { onPerformAction("mark_cancelled", adminNote, bankTranInput) },
                            enabled = !submitting,
                            modifier = Modifier
                                .fillMaxWidth()
                                .minimumInteractiveComponentSize()
                                .testTag("admin_purchase_cancel_button")
                        ) {
                            Text("Mark as Cancelled", color = MaterialTheme.colorScheme.error)
                        }
                    }
                } else if (item.adminNote.isNotBlank()) {
                    Text(
                        text = "Admin note: ${item.adminNote}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.minimumInteractiveComponentSize()
            ) {
                Text("Close")
            }
        }
    )
}

@Composable
fun AdminManualPurchaseGrantDialog(
    courses: List<AdminPurchaseCourseOption>,
    submitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (studentEmailOrId: String, courseId: String, amount: Double?, paymentMethod: String, note: String) -> Unit
) {
    var studentInput by remember { mutableStateOf("") }
    var selectedCourseId by remember(courses) {
        mutableStateOf(courses.firstOrNull { it.isPremium }?.id ?: courses.firstOrNull()?.id.orEmpty())
    }
    val initialPrice = remember(selectedCourseId, courses) {
        courses.find { it.id == selectedCourseId }?.price?.takeIf { it > 0 }?.toInt()?.toString().orEmpty()
    }
    var amountInput by remember(selectedCourseId) { mutableStateOf(initialPrice) }
    var paymentMethod by remember { mutableStateOf("Admin Grant") }
    var note by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Grant Course Access", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 440.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "Unlock a course for a student or record an offline payment (bKash, Nagad, Bank).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedTextField(
                    value = studentInput,
                    onValueChange = { studentInput = it },
                    label = { Text("Student Email or ID") },
                    placeholder = { Text("student@example.com") },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_grant_student_input")
                )

                Text(
                    text = "Select Course",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold
                )
                if (courses.isEmpty()) {
                    Text(
                        text = "No courses loaded yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        courses.forEach { c ->
                            val selected = selectedCourseId == c.id
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (selected) {
                                    MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f)
                                } else {
                                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)
                                },
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .minimumInteractiveComponentSize()
                                    .clickable { selectedCourseId = c.id }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = c.title,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = if (c.isPremium) AdminPurchaseRules.formatMoney(c.price, "BDT") else "Free",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }

                OutlinedTextField(
                    value = amountInput,
                    onValueChange = { amountInput = it.filter { ch -> ch.isDigit() || ch == '.' } },
                    label = { Text("Amount (BDT)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_grant_amount_input")
                )

                Text(
                    text = "Payment Channel",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AdminPurchaseRules.MANUAL_PAYMENT_METHODS.forEach { method ->
                        FilterChip(
                            selected = paymentMethod == method,
                            onClick = { paymentMethod = method },
                            label = { Text(method) }
                        )
                    }
                }

                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Reference / Note (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val parsedAmount = amountInput.trim().toDoubleOrNull()
                    onSubmit(studentInput, selectedCourseId, parsedAmount, paymentMethod, note)
                },
                enabled = !submitting && studentInput.isNotBlank() && selectedCourseId.isNotBlank(),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("admin_grant_submit_button")
            ) {
                Text(if (submitting) "Saving..." else "Unlock Course")
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.minimumInteractiveComponentSize()
            ) {
                Text("Cancel")
            }
        }
    )
}

@Composable
private fun PurchaseDetailFieldRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.width(80.dp)
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun PurchaseDetailCopyRow(
    label: String,
    value: String,
    onCopy: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.width(80.dp)
        )
        Text(
            text = value,
            style = MaterialTheme.typography.labelSmall,
            fontFamily = FontFamily.Monospace,
            modifier = Modifier.weight(1f)
        )
        IconButton(
            onClick = onCopy,
            modifier = Modifier.minimumInteractiveComponentSize()
        ) {
            Icon(
                imageVector = Icons.Filled.ContentCopy,
                contentDescription = "Copy $label",
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
