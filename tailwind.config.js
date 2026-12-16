import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
    darkMode: 'class',
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.tsx',
    ],

    theme: {
        extend: {
            colors: {
                'green-deep': '#0C3325',
                'green-forest': '#103C2B',
                lime: {
                    DEFAULT: '#B7E35C',
                    50: '#f7fee7',
                    100: '#ecfccb',
                    200: '#d9f99d',
                    300: '#bef264',
                    400: '#a3e635',
                    500: '#84cc16',
                    600: '#65a30d',
                    700: '#4d7c0f',
                    800: '#3f6212',
                    900: '#365314',
                },
                paper: '#F4F6EF',
                mint: '#DFE9CE',
                ink: '#10271D',
                muted: '#5F756A',
            },
            fontFamily: {
                sans: ['"DM Sans"', ...defaultTheme.fontFamily.sans],
                serif: ['"Instrument Serif"', ...defaultTheme.fontFamily.serif],
                mono: ['"IBM Plex Mono"', ...defaultTheme.fontFamily.mono],
                jakarta: ['"Plus Jakarta Sans"', ...defaultTheme.fontFamily.sans],
            },
            maxWidth: {
                '1440': '1440px',
            },
            borderRadius: {
                sm: '2px',
            },
            animation: {
                marquee: 'marquee 25s linear infinite',
                marqueeReverse: 'marqueeReverse 25s linear infinite',
                'waste-rise': 'wasteRise 14s ease-in-out infinite',
            },
            keyframes: {
                marquee: {
                    '0%': { transform: 'translateX(0%)' },
                    '100%': { transform: 'translateX(-100%)' },
                },
                marqueeReverse: {
                    '0%': { transform: 'translateX(-100%)' },
                    '100%': { transform: 'translateX(0%)' },
                },
                wasteRise: {
                    '0%': { transform: 'translateY(0) rotate(0deg)', opacity: '0' },
                    '15%': { opacity: '0.28' },
                    '50%': { transform: 'translateY(-260px) translateX(14px) rotate(calc(var(--waste-rot) / 2))' },
                    '85%': { opacity: '0.28' },
                    '100%': { transform: 'translateY(-560px) rotate(var(--waste-rot))', opacity: '0' },
                },
            },
        },
    },

    plugins: [forms],
};

