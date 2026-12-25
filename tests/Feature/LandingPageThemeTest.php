<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LandingPageThemeTest extends TestCase
{
    use RefreshDatabase;

    public function test_landing_page_is_light_only(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200);
        // Dark mode was removed (2026-12-08): nothing may switch the page to dark, not a saved choice nor the device setting.
        $response->assertDontSee('localStorage.getItem(\'theme\')', false);
        $response->assertDontSee('prefers-color-scheme: dark', false);
    }
}

