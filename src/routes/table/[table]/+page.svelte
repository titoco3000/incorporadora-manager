<script lang="ts">
	import DataTable from '$lib/components/DataTable.svelte';

	let { data } = $props();
</script>

{#key data.tableSlug}
	<DataTable type={data.tableSlug} rows={data.rows} />
{/key}
