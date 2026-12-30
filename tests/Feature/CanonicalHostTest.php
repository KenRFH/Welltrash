<?php

beforeEach(fn () => config(['app.url' => 'https://welltrash.com/']));

test('www pages 301 to the same path on the main address', function () {
    $this->get('https://www.welltrash.com/layanan?utm_source=ig')
        ->assertStatus(301)
        ->assertHeader('Location', 'https://welltrash.com/layanan?utm_source=ig');
    $this->get('https://www.welltrash.com/')
        ->assertStatus(301)
        ->assertHeader('Location', 'https://welltrash.com/');
});

test('index.php urls 301 to the clean url', function () {
    $this->withServerVariables(['SCRIPT_NAME' => '/index.php', 'SCRIPT_FILENAME' => '/index.php'])
        ->get('https://welltrash.com/index.php/layanan')
        ->assertStatus(301)
        ->assertHeader('Location', 'https://welltrash.com/layanan');
});

test('a tab still open on www is told to reload on the main address', function () {
    $this->get('https://www.welltrash.com/layanan', ['X-Inertia' => 'true'])
        ->assertStatus(409)
        ->assertHeader('X-Inertia-Location', 'https://welltrash.com/layanan');
});

test('main address, posts and the operator api are not redirected', function () {
    $this->withServerVariables(['SCRIPT_NAME' => '/index.php', 'SCRIPT_FILENAME' => '/index.php'])
        ->get('https://welltrash.com/layanan')->assertOk()
        ->assertSee('<link rel="canonical" href="https://welltrash.com/layanan">', false);
    $this->get('https://welltrash.com/')->assertOk()
        ->assertSee('<link rel="canonical" href="https://welltrash.com">', false);
    $this->post('https://www.welltrash.com/login')->assertSessionHasErrors('email'); // reached the login form handler
    $this->get('https://www.welltrash.com/api/operator/app-version')->assertOk();
});

test('canonical ignores the requested host', function () {
    $this->get('https://other-host.test/layanan')->assertOk()
        ->assertSee('<link rel="canonical" href="https://welltrash.com/layanan">', false);
});
