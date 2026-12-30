<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** One address per page for Google: www and /index.php/... go to the same path on APP_URL. */
class RedirectToCanonicalHost
{
    public function handle(Request $request, Closure $next): Response
    {
        $root = rtrim(config('app.url'), '/');
        $duplicate = $request->getHost() === 'www.' . parse_url($root, PHP_URL_HOST)
            || str_ends_with($request->getBaseUrl(), '/index.php');

        // Only page loads: redirecting a POST would drop the submitted form.
        if (!$duplicate || !$request->isMethodSafe()) {
            return $next($request);
        }

        $query = $request->getQueryString();
        $url = $root . $request->getPathInfo() . ($query === null ? '' : "?{$query}");

        // A tab still open on www navigates by XHR, which cannot follow a cross-origin 301; Inertia reloads the page instead.
        return $request->header('X-Inertia') ? Inertia::location($url) : redirect()->away($url, 301);
    }
}
