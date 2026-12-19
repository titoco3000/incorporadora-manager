<script lang="ts">
	import { formatMoney } from '$lib/format';

	interface Slice {
		id: number;
		name: string;
		total: number;
		href: string;
	}

	// Parts of a total, largest first. Slices and legend rows link to their transactions.
	let { slices, label }: { slices: Slice[]; label: string } = $props();

	const COLORS = 7; // --slice-1 to --slice-7 in app.css; the smaller ones share a gray "Outros"
	const RADIUS = 38;

	const positive = $derived(slices.filter((s) => s.total > 0));
	const total = $derived(positive.reduce((sum, s) => sum + s.total, 0));

	let expanded = $state(false);
	let hovered = $state<number | null>(null);

	// A type keeps its color when the period changes
	let colors: Record<number, number> = {};
	function assignColors(main: Slice[]) {
		const used = main.map((s) => colors[s.id]);
		const free = Array.from({ length: COLORS }, (_, i) => i + 1).filter((c) => !used.includes(c));
		colors = Object.fromEntries(main.map((s) => [s.id, colors[s.id] ?? free.shift()!]));
		return colors;
	}

	const OTHERS = -1;
	const main = $derived(positive.slice(0, COLORS));
	const others = $derived(positive.slice(COLORS));
	const arcs = $derived.by(() => {
		const assigned = assignColors(main);
		const parts = main.map((s) => ({ ...s, color: `var(--slice-${assigned[s.id]})` }));
		if (others.length) {
			parts.push({
				id: OTHERS,
				name: `Outros (${others.length})`,
				total: others.reduce((sum, s) => sum + s.total, 0),
				href: '',
				color: 'var(--slice-others)'
			});
		}
		let start = 0;
		return parts.map((part) => {
			const share = (part.total / total) * 100;
			const arc = { ...part, share, start };
			start += share;
			return arc;
		});
	});
	const current = $derived(arcs.find((a) => a.id === hovered));

	const percent = (share: number) =>
		share < 1 ? '< 1%' : `${share.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`;
	const gap = $derived(arcs.length > 1 ? 0.6 : 0);
</script>

{#snippet legendRow(color: string, name: string, share: number, value: number)}
	<i style="background: {color}"></i>
	<span class="name">{name}</span>
	<span class="percent">{percent(share)}</span>
	<span class="value">{formatMoney(value)}</span>
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -->
{#if arcs.length}
	<div class="donut">
		<!-- The legend says the same in text -->
		<div class="ring" aria-hidden="true">
			<svg viewBox="0 0 100 100">
				{#each arcs as arc (arc.id)}
					{#snippet circle()}
						<circle
							cx="50"
							cy="50"
							r={RADIUS}
							pathLength="100"
							stroke={arc.color}
							stroke-dasharray="{Math.max(0.3, arc.share - gap)} 100"
							stroke-dashoffset={-arc.start}
							class:dim={hovered !== null && hovered !== arc.id}
							class:active={hovered === arc.id}
							role="presentation"
							onpointerenter={() => (hovered = arc.id)}
							onpointerleave={() => (hovered = null)}
						/>
					{/snippet}
					{#if arc.href}
						<a href={arc.href} tabindex="-1">{@render circle()}</a>
					{:else}
						{@render circle()}
					{/if}
				{/each}
			</svg>
			<div class="center">
				<span>{current?.name ?? label}</span>
				<strong>{formatMoney(current?.total ?? total)}</strong>
				{#if current}<span>{percent(current.share)}</span>{/if}
			</div>
		</div>

		<ul>
			{#each arcs as arc (arc.id)}
				<li>
					{#if arc.href}
						<a
							class="row"
							class:active={hovered === arc.id}
							href={arc.href}
							onpointerenter={() => (hovered = arc.id)}
							onpointerleave={() => (hovered = null)}
							onfocus={() => (hovered = arc.id)}
							onblur={() => (hovered = null)}
						>
							{@render legendRow(arc.color, arc.name, arc.share, arc.total)}
						</a>
					{:else}
						<button
							class="row"
							class:active={hovered === arc.id}
							aria-expanded={expanded}
							onclick={() => (expanded = !expanded)}
							onpointerenter={() => (hovered = arc.id)}
							onpointerleave={() => (hovered = null)}
						>
							{@render legendRow(arc.color, arc.name, arc.share, arc.total)}
						</button>
						{#if expanded}
							<ul class="others">
								{#each others as other (other.id)}
									<li>
										<a class="row" href={other.href}>
											{@render legendRow(
												'transparent',
												other.name,
												(other.total / total) * 100,
												other.total
											)}
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{:else}
	<p>Nada neste período.</p>
{/if}

<style>
	.donut {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1rem 1.5rem;
	}
	.ring {
		position: relative;
		width: min(17rem, 100%);
		aspect-ratio: 1;
	}
	svg {
		display: block;
		width: 100%;
		transform: rotate(-90deg);
		animation: turn 0.7s ease-out;
	}
	circle {
		fill: none;
		stroke-width: 17;
		cursor: pointer;
		animation: sweep 0.7s ease-out;
		transition:
			stroke-dasharray 0.4s,
			stroke-dashoffset 0.4s,
			stroke-width 0.2s,
			opacity 0.2s;
	}
	circle.active {
		stroke-width: 21;
	}
	circle.dim {
		opacity: 0.4;
	}
	@keyframes sweep {
		from {
			stroke-dasharray: 0 100;
		}
	}
	@keyframes turn {
		from {
			opacity: 0;
			transform: rotate(-180deg);
		}
	}
	.center {
		position: absolute;
		inset: 24%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
		pointer-events: none;
	}
	.center strong {
		color: var(--text-color-2);
		font-size: 1.05rem;
		white-space: nowrap;
	}
	ul {
		flex: 1 1 17rem;
		min-width: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: grid;
		grid-template-columns: 1rem 1fr auto auto;
		align-items: center;
		gap: 0.25rem 0.6rem;
		width: 100%;
		min-height: 44px;
		padding: 0.25rem 0.5rem;
		border: none;
		border-radius: 0.375rem;
		text-align: left;
		text-decoration: none;
	}
	.row:hover,
	.row.active {
		background: var(--bg-color-4);
	}
	i {
		width: 1rem;
		height: 1rem;
		border-radius: 4px;
	}
	.name {
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	.percent,
	.value {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.percent {
		font-weight: 700;
	}
	/* Keeps the percentages in one column */
	.value {
		min-width: 6.2rem;
	}
</style>
