package com.example

import com.example.core.network.BackendUrlConfig
import org.junit.Assert.assertEquals
import org.junit.Test

class BackendUrlConfigTest {

    @Test
    fun `blank input falls back to bornoza production url`() {
        assertEquals("https://bornoza.vercel.app", BackendUrlConfig.normalizeBaseUrl(""))
        assertEquals("https://bornoza.vercel.app", BackendUrlConfig.normalizeBaseUrl("   "))
        assertEquals("https://bornoza.vercel.app", BackendUrlConfig.normalizeBaseUrl(null))
    }

    @Test
    fun `retired legacy engwithai host upgrades to bornoza`() {
        assertEquals(
            "https://bornoza.vercel.app",
            BackendUrlConfig.normalizeBaseUrl("https://engwithai.vercel.app")
        )
        assertEquals(
            "https://bornoza.vercel.app",
            BackendUrlConfig.normalizeBaseUrl("engwithai.vercel.app/api/")
        )
    }

    @Test
    fun `missing scheme, trailing slash, api suffix, and vercel typo are normalized`() {
        assertEquals(
            "https://bornoza.vercel.app",
            BackendUrlConfig.normalizeBaseUrl("bornoza.vercel.cpp/api/")
        )
        assertEquals(
            "https://bornoza.vercel.app",
            BackendUrlConfig.normalizeBaseUrl("https://bornoza.vercel.app/api")
        )
        assertEquals(
            "http://localhost:3000",
            BackendUrlConfig.normalizeBaseUrl("localhost:3000/")
        )
    }
}
