<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SpreadsheetMitraApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_wrong_key_is_rejected_without_leaking_the_server_key(): void
    {
        config(['services.spreadsheet.api_key' => 'secret-key']);

        $res = $this->getJson('/api/mitra', ['X-API-KEY' => 'guess'])->assertUnauthorized();
        $this->assertStringNotContainsString('secret-key', $res->getContent());
        $this->assertSame(['message' => 'Unauthorized'], $res->json());

        $this->getJson('/api/mitra', ['X-API-KEY' => 'secret-key'])->assertOk();
    }

    public function test_unset_server_key_does_not_open_the_endpoint(): void
    {
        config(['services.spreadsheet.api_key' => null]);

        $this->getJson('/api/mitra')->assertUnauthorized();
        $this->getJson('/api/mitra', ['X-API-KEY' => ''])->assertUnauthorized();
    }
}
