<script lang="ts">
	import { Monitor, Moon, Sun } from 'lucide-svelte';

	type Theme = 'system' | 'light' | 'dark';

	// Each click goes to `next`: system, light, dark, system...
	const themes = {
		system: { label: 'Sistema', icon: Monitor, next: 'light' },
		light: { label: 'Claro', icon: Sun, next: 'dark' },
		dark: { label: 'Escuro', icon: Moon, next: 'system' }
	} as const;

	// data-theme is set before the first paint by the script in app.html.
	let theme = $state<Theme>((document.documentElement.dataset.theme as Theme) ?? 'system');
	const Icon = $derived(themes[theme].icon);

	function nextTheme() {
		theme = themes[theme].next;
		if (theme === 'system') delete document.documentElement.dataset.theme;
		else document.documentElement.dataset.theme = theme;
		try {
			if (theme === 'system') localStorage.removeItem('theme');
			else localStorage.setItem('theme', theme);
		} catch {
			/* storage blocked: the choice lasts until reload */
		}
	}
</script>

<button type="button" onclick={nextTheme}>
	Tema: {themes[theme].label}
	<Icon size={18} />
</button>

<style>
	button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 1rem;
		width: 100%;
		border: none;
		color: var(--text-color-1);
		font-size: 0.9rem;
		border-radius: 0.375rem;
		transition: background 0.15s;
	}
	button:hover {
		background: var(--bg-color-4);
		color: var(--text-color-2);
	}
</style>
