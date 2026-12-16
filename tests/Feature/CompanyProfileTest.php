<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\CompanySeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyProfileTest extends TestCase
{
    use RefreshDatabase;

    private function mitra(): User
    {
        $this->seed([UserSeeder::class, CompanySeeder::class]);

        return User::where('email', 'company@welltrash.com')->firstOrFail();
    }

    public function test_profile_shows_login_email(): void
    {
        $user = $this->mitra();

        $this->actingAs($user)->get(route('company.mitra'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Company/Mitra')->where('email', $user->email));
    }

    public function test_mitra_can_replace_profile_photo(): void
    {
        Storage::fake('public');
        $user = $this->mitra();

        $this->actingAs($user)->post(route('company.mitra.logo'), ['logo' => UploadedFile::fake()->image('a.png')])->assertRedirect();
        $first = $user->company->fresh()->logo_path;
        Storage::disk('public')->assertExists($first);

        $this->actingAs($user)->post(route('company.mitra.logo'), ['logo' => UploadedFile::fake()->image('b.jpg')])->assertRedirect();
        $second = $user->company->fresh()->logo_path;

        $this->assertNotSame($first, $second);
        Storage::disk('public')->assertExists($second);
        Storage::disk('public')->assertMissing($first);
    }

    public function test_profile_photo_rejects_non_images(): void
    {
        Storage::fake('public');
        $user = $this->mitra();

        $this->actingAs($user)
            ->post(route('company.mitra.logo'), ['logo' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')])
            ->assertSessionHasErrors('logo');
        $this->assertNull($user->company->fresh()->logo_path);
    }

    public function test_mitra_can_set_pickup_coordinates(): void
    {
        $user = $this->mitra();

        $this->actingAs($user)
            ->patch(route('company.mitra.coordinates'), ['latitude' => -8.1724, 'longitude' => 113.6995])
            ->assertRedirect();

        $company = $user->company->fresh();
        $this->assertEqualsWithDelta(-8.1724, $company->latitude, 0.00001);
        $this->assertEqualsWithDelta(113.6995, $company->longitude, 0.00001);
        $this->assertSame('manual', $company->coordinates_source);
    }

    public function test_pickup_coordinates_are_validated(): void
    {
        $user = $this->mitra();

        $this->actingAs($user)
            ->patch(route('company.mitra.coordinates'), ['latitude' => 120, 'longitude' => 'abc'])
            ->assertSessionHasErrors(['latitude', 'longitude']);
    }
}
