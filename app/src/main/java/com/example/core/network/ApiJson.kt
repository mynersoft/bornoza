package com.example.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

object ApiJson {
    val instance: Json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
        explicitNulls = false
        coerceInputValues = true
    }
}

@Serializable
data class ApiErrorPayload(
    val code: String? = null,
    val message: String? = null
)

@Serializable
data class ApiEnvelope<T>(
    val success: Boolean = true,
    val data: T? = null,
    val error: ApiErrorPayload? = null
)
