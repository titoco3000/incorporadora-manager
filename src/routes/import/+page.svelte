<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { api } from '$lib/api';
	import { interpretContracts } from '$lib/contractPdfs';
	import { isPdf, uploadDocument } from '$lib/documents';
	import ChoiceInput from '$lib/components/ChoiceInput.svelte';
	import CustomInput from '$lib/components/CustomInput.svelte';
	import SelectInput from '$lib/components/SelectInput.svelte';
	import { formatDate } from '$lib/dates';
	import { formatMoney } from '$lib/format';
	import {
		findRegistered,
		interpretFile,
		sameName,
		type ImportItem,
		type ImportTable,
		type Progress,
		type Registered
	} from '$lib/spreadsheet';
	import { choiceOf, investment, movement } from '$lib/tables';
	import { showToast } from '$lib/toast.svelte';
	import type { Choice, CustomInputType } from '$lib/types/CustomInput';
	import {
		Check,
		CircleAlert,
		FileSpreadsheet,
		FileText,
		LoaderCircle,
		Trash2,
		Undo2
	} from 'lucide-svelte';
	import { onDestroy, tick } from 'svelte';

	interface Column {
		key: string;
		label: string;
		type: CustomInputType;
		width: number; // rem
		choices?: Choice[];
		when?: (data: Record<string, any>) => boolean;
		required?: boolean;
	}
	interface Section {
		id: string;
		title: string;
		one: string;
		many: string;
		has: (item: ImportItem) => boolean;
		columns: Column[];
	}

	const PAGE = 100;

	const name: Column = { key: 'name', label: 'Nome', type: 'text', width: 14, required: true };
	const obs: Column = { key: 'obs', label: 'Observações', type: 'text', width: 13 };
	const cnpj: Column = { key: 'cnpj', label: 'CNPJ', type: 'cnpj', width: 12 };
	const company: Column = {
		key: 'companyId',
		label: 'Empresa',
		type: 'company',
		width: 12,
		required: true
	};
	const building: Column = { key: 'buildingId', label: 'Imóvel', type: 'building', width: 10 };
	const entry = (label: string): Column[] => [
		{ key: 'date', label: 'Data', type: 'date', width: 11, required: true },
		{ ...company, label },
		{ key: 'value', label: 'Valor', type: 'value', width: 8, required: true },
		{ key: 'transactionTypeId', label: 'Tipo', type: 'transactionType', width: 10, required: true },
		building,
		{ key: 'document', label: 'Nº doc.', type: 'text', width: 7 },
		obs
	];
	// Dates and amounts are never cut; the other columns share what is left
	const flex = ({ type, width }: Column) =>
		type === 'date' ? '0 0 9rem' : type === 'value' ? '0 0 7.5rem' : `${width} 1 ${width}rem`;
	const inTable = (table: ImportTable) => (item: ImportItem) => item.table === table;

	const sections: Section[] = [
		{
			id: 'clients',
			title: 'Clientes novos',
			one: 'cliente',
			many: 'clientes',
			has: (i) => i.table === 'companies' && i.data.isClient,
			columns: [name, cnpj, { key: 'hqAddress', label: 'Endereço', type: 'text', width: 14 }, obs]
		},
		{
			id: 'suppliers',
			title: 'Fornecedores novos',
			one: 'fornecedor',
			many: 'fornecedores',
			has: (i) => i.table === 'companies' && !i.data.isClient,
			columns: [name, cnpj, obs]
		},
		{
			id: 'contacts',
			title: 'Contatos',
			one: 'contato',
			many: 'contatos',
			has: inTable('contacts'),
			columns: [
				name,
				company,
				{ key: 'phone', label: 'Telefone', type: 'phone', width: 10 },
				{ key: 'email', label: 'E-mail', type: 'email', width: 13 },
				{ key: 'role', label: 'Cargo', type: 'text', width: 9 }
			]
		},
		{
			id: 'buildings',
			title: 'Imóveis novos',
			one: 'imóvel',
			many: 'imóveis',
			has: inTable('buildings'),
			columns: [
				name,
				{ key: 'address', label: 'Endereço', type: 'text', width: 16, required: true },
				{ key: 'iptuId', label: 'Nº IPTU', type: 'text', width: 10 },
				{ key: 'characteristics', label: 'Características', type: 'text', width: 13 }
			]
		},
		{
			id: 'contracts',
			title: 'Contratos',
			one: 'contrato',
			many: 'contratos',
			has: inTable('contracts'),
			columns: [
				company,
				{ ...building, required: true },
				{ key: 'startValue', label: 'Valor', type: 'value', width: 8 },
				{ key: 'startDate', label: 'Início', type: 'date', width: 11, required: true },
				{ key: 'expirationDate', label: 'Vencimento', type: 'date', width: 11 },
				obs
			]
		},
		{
			id: 'types',
			title: 'Tipos de transação novos',
			one: 'tipo',
			many: 'tipos',
			has: inTable('types'),
			columns: [name, { ...movement, width: 13 }, { ...investment, width: 10 }]
		},
		{
			id: 'income',
			title: 'Entradas',
			one: 'entrada',
			many: 'entradas',
			has: (i) => i.table === 'transactions' && !isExpense(i),
			columns: entry('Cliente')
		},
		{
			id: 'expense',
			title: 'Despesas',
			one: 'despesa',
			many: 'despesas',
			has: (i) => i.table === 'transactions' && isExpense(i),
			columns: entry('Fornecedor')
		}
	];

	let fileName = $state('');
	let pdf = $state(false); // contracts in PDF, and not a spreadsheet
	let several = $state(false); // more than one PDF
	// Already uploaded: not again if saving fails and is repeated
	let sent = new WeakMap<File, { documentKey: string; documentName: string }>();
	let hasScan = $state(false); // some pages of the PDF are images
	let warnings = $state.raw<string[]>([]);
	let progress = $state<Progress | null>(null);
	let seconds = $state(0); // since the file was chosen
	let stepStart = $state(0);
	let attempt = 0; // cancelling makes the answer of the previous one be ignored
	let error = $state('');
	let items = $state<ImportItem[]>([]);
	let registered = $state.raw<Registered>({
		companies: [],
		buildings: [],
		types: [],
		contracts: [],
		transactions: []
	});
	let unused = $state.raw<string[]>([]);
	let limits = $state<Record<string, number>>({});
	let checked = $state(false); // tried to import: say what is missing
	let saving = $state(false);
	let dragging = $state(false);

	const included = $derived(items.filter((i) => !i.removed));

	// Follows the corrections: another company, date or amount is compared again
	const repeated = $derived(findRegistered(items, registered.transactions));

	function describeRegistered(t: Registered['transactions'][number]) {
		const name = (rows: { id: number; name: string }[], id: number | null) =>
			rows.find((r) => r.id === id)?.name;
		return [
			formatDate(t.date),
			name(registered.companies, t.companyId),
			formatMoney(t.value),
			t.document && `documento ${t.document}`
		]
			.filter(Boolean)
			.join(' · ');
	}

	// --- Lists to choose from: what is registered plus what is being added ---
	const added = (table: ImportTable) =>
		included
			.filter((i) => i.table === table && i.data.name)
			.map((i) => ({ id: i.key, name: `${i.data.name}`, isExpense: !!i.data.isExpense }));
	const companyOptions = $derived([...registered.companies, ...added('companies')]);
	const buildingOptions = $derived([...registered.buildings, ...added('buildings')]);
	const typeOptions = $derived([...registered.types, ...added('types')]);
	const expenseTypes = $derived(
		new Set<unknown>([
			...registered.types.filter((t) => t.isExpense).map((t) => t.id),
			...items.filter((i) => i.table === 'types' && i.data.isExpense).map((i) => i.key)
		])
	);

	const isExpense = (item: ImportItem) => expenseTypes.has(item.data.transactionTypeId);

	function optionsFor(column: Column) {
		if (column.type === 'company') return companyOptions;
		if (column.type === 'building') return buildingOptions;
		return column.type === 'transactionType' ? typeOptions : null;
	}
	const optionIds = $derived({
		company: new Set<unknown>(companyOptions.map((o) => o.id)),
		building: new Set<unknown>(buildingOptions.map((o) => o.id)),
		transactionType: new Set<unknown>(typeOptions.map((o) => o.id))
	});

	const shown = $derived(
		sections
			.map((section) => {
				const rows = items.filter(section.has);
				return { ...section, rows, count: rows.filter((i) => !i.removed).length };
			})
			.filter((s) => s.rows.length)
	);

	function problem(item: ImportItem, column: Column): string {
		if (item.removed || column.choices) return ''; // a choice always has one option
		const value = item.data[column.key];
		if (column.type in optionIds) {
			const found = optionIds[column.type as keyof typeof optionIds].has(value);
			return column.required && !found ? 'Escolha' : '';
		}
		if (column.required && (value === null || value === undefined || !`${value}`.trim())) {
			return 'Preencha';
		}
		if (column.key === 'value' && Number(value) === 0) return 'Preencha';
		if (column.key === 'name' && item.table !== 'contacts') {
			const existing = registered[item.table as 'companies' | 'buildings' | 'types'];
			const repeated =
				existing.some((r) => sameName(r.name, value)) ||
				included.some((i) => i !== item && i.table === item.table && sameName(i.data.name, value));
			if (repeated) return 'Nome repetido';
		}
		return '';
	}

	const problems = $derived(
		shown.reduce((n, s) => n + s.rows.filter((i) => s.columns.some((c) => problem(i, c))).length, 0)
	);
	const summary = $derived(
		shown
			.filter((s) => s.count)
			.map((s) => `${s.count} ${s.count === 1 ? s.one : s.many}`)
			.join(', ')
	);

	const sum = (rows: ImportItem[]) => rows.reduce((n, i) => n + Number(i.data.value ?? 0), 0);

	// --- Waiting ---
	const steps = $derived<{ id: Progress['step']; label: string }[]>(
		several
			? [{ id: 'files', label: 'Ler os contratos' }]
			: pdf
				? [
						{ id: 'open', label: 'Abrir o arquivo' },
						...(hasScan ? [{ id: 'scan' as const, label: 'Ler as páginas digitalizadas' }] : []),
						{ id: 'entities', label: 'Entender o contrato' }
					]
				: [
						{ id: 'open', label: 'Abrir o arquivo' },
						{ id: 'entities', label: 'Procurar empresas e imóveis novos' },
						{ id: 'transactions', label: 'Ler os lançamentos' }
					]
	);
	const stepIndex = $derived(steps.findIndex((s) => s.id === progress?.step));

	// How much of the bar is full. The model gives no progress inside a request, so between answers
	// the bar moves with the time, slower and slower, and never reaches the next mark by itself.
	const percent = $derived.by(() => {
		if (!progress || progress.step === 'open') return 2;
		const waited = (typical: number) => 1 - Math.exp(-(seconds - stepStart) / typical);
		if (progress.step === 'files') {
			const { done = 0, total = 1 } = progress;
			return 2 + 96 * Math.max(done / total, 0.9 * waited(8 * total));
		}
		if (progress.step === 'scan') return 5 + (50 * (progress.done ?? 0)) / (progress.total || 1);
		if (progress.step === 'entities') {
			return hasScan ? 55 + 42 * waited(25) : 5 + (pdf ? 90 : 40) * waited(25);
		}
		const { done = 0, total = 0 } = progress;
		const real = total ? done / total : 1;
		return 45 + 55 * Math.max(real, 0.9 * waited(35));
	});
	const clock = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

	let timer: ReturnType<typeof setInterval> | undefined;
	function stopWaiting() {
		clearInterval(timer);
		attempt++;
		progress = null;
	}
	onDestroy(stopWaiting);

	// --- Steps ---
	async function open(list: FileList | null | undefined) {
		const files = [...(list ?? [])];
		if (!files.length || progress) return;
		error = '';
		const pdfs = files.every(isPdf);
		if (files.length > 1 && !pdfs) {
			error = 'Escolha uma planilha por vez, ou vários contratos em PDF.';
			return;
		}
		const current = ++attempt;
		pdf = pdfs;
		several = files.length > 1;
		fileName = several ? `${files.length} contratos em PDF` : files[0].name;
		sent = new WeakMap();
		warnings = [];
		hasScan = false;
		seconds = stepStart = 0;
		progress = { step: 'open' };
		const start = Date.now();
		timer = setInterval(() => (seconds = Math.floor((Date.now() - start) / 1000)), 500);
		try {
			const onprogress = (next: Progress) => {
				if (current !== attempt) throw new Error('Cancelado'); // stops the next requests
				if (next.step !== progress?.step) stepStart = seconds;
				progress = next;
				if (next.step === 'scan') hasScan = true;
			};
			const result = pdfs
				? await interpretContracts(files, onprogress)
				: await interpretFile(files[0], onprogress);
			if (current !== attempt) return;
			registered = result.registered;
			unused = result.unused;
			warnings = result.warnings ?? [];
			items = result.items;
			limits = {};
			checked = false;
			if (!items.length) error = 'Não encontrei nada para cadastrar neste arquivo.';
		} catch (e) {
			if (current !== attempt) return;
			items = [];
			error = (e as Error).message || 'Não foi possível ler o arquivo. Tente de novo.';
		} finally {
			if (current === attempt) stopWaiting();
		}
	}

	function setAll(rows: ImportItem[], removed: boolean) {
		for (const item of rows) {
			if (removed) item.removed = true;
			else include(item);
		}
	}

	// --- What is not registered yet, and may be there with another name ---
	type NewTable = 'companies' | 'buildings' | 'types';
	const FIELDS = {
		companies: 'companyId',
		buildings: 'buildingId',
		types: 'transactionTypeId'
	};
	const isNew = (item: ImportItem) => item.table in FIELDS;
	const nameOf = (table: ImportTable, id: number | string) =>
		typeof id === 'number'
			? registered[table as NewTable].find((r) => r.id === id)?.name
			: items.find((i) => i.key === id)?.data.name;

	// With several contracts, it may also be another new one, written in another way
	const otherOptions = (item: ImportItem): { id: number | string; name: string }[] => [
		...registered[item.table as NewTable],
		...(several ? added(item.table).filter((o) => o.id !== item.key) : [])
	];

	function usedIn(item: ImportItem) {
		if (pdf) return ''; // a contract has no rows to point to
		const field = FIELDS[item.table as NewTable];
		const rows = items.filter((i) => i.data[field] === item.key).map((i) => i.row);
		return rows.length > 12 ? `${rows.slice(0, 12).join(', ')}...` : rows.join(', ');
	}

	function useOther(item: ImportItem, id: number | string) {
		if (item.sameAs) return; // the list may tell the same choice twice
		const field = FIELDS[item.table as NewTable];
		item.moved = items.filter((i) => i.data[field] === item.key).map((i) => ({ item: i, field }));
		for (const { item: user } of item.moved) user.data[field] = id;
		item.sameAs = id;
		item.removed = true;
	}

	function include(item: ImportItem) {
		// Only what was not changed by hand since then goes back
		for (const { item: user, field } of item.moved) {
			if (user.data[field] === item.sameAs) user.data[field] = item.key;
		}
		item.moved = [];
		item.sameAs = null;
		item.removed = false;
	}

	// Another contract of the same company for the same building: maybe this one, already registered
	const sameContract = (item: ImportItem) =>
		item.table === 'contracts' && !item.removed
			? registered.contracts.find(
					(c) => c.companyId === item.data.companyId && c.buildingId === item.data.buildingId
				)
			: undefined;

	// The same in this list: maybe the same contract in two files. An amendment is a contract of its
	// own, and starts on another date.
	const repeatedContract = (item: ImportItem) =>
		item.table === 'contracts' &&
		!item.removed &&
		item.data.companyId !== null &&
		item.data.buildingId !== null &&
		included.some(
			(i) =>
				i !== item &&
				i.table === 'contracts' &&
				i.data.companyId === item.data.companyId &&
				i.data.buildingId === item.data.buildingId &&
				i.data.startDate === item.data.startDate
		);

	// One after the other: with a slow connection, several at once would take the same time
	async function withDocuments() {
		const contracts = [];
		for (const { key, data, file } of included.filter((i) => i.table === 'contracts')) {
			if (file && !sent.has(file)) sent.set(file, await uploadDocument(file));
			contracts.push({ ...data, key, ...(file && sent.get(file)) });
		}
		return contracts;
	}

	async function save() {
		if (saving) return;
		error = '';
		checked = true;
		if (problems) {
			for (const s of shown) limits[s.id] = Infinity;
			await tick();
			const cell = document.querySelector<HTMLElement>('.problem');
			cell?.scrollIntoView({ block: 'center' });
			cell?.querySelector('input')?.focus({ preventScroll: true });
			return;
		}
		saving = true;
		const rows = (table: ImportTable) =>
			included.filter((i) => i.table === table).map((i) => ({ ...i.data, key: i.key }));
		try {
			const contracts = await withDocuments();
			const { historyId, count } = await api.import.save({
				fileName: several
					? `${new Set(contracts.map((r) => r.documentKey)).size} contratos em PDF`
					: fileName,
				companies: rows('companies'),
				buildings: rows('buildings'),
				types: rows('types'),
				contacts: rows('contacts'),
				contracts,
				transactions: rows('transactions')
			});
			const transactions = included.some((i) => i.table === 'transactions');
			items = [];
			showToast(count === 1 ? '1 registro importado.' : `${count} registros importados.`, {
				historyId
			});
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(transactions ? '/table/transaction' : pdf ? '/table/contract' : '/history');
		} catch (e) {
			error = (e as Error).message || 'Não foi possível importar. Nada foi gravado.';
		} finally {
			saving = false;
		}
	}

	const QUESTION = 'Sair sem importar? As correções feitas aqui serão perdidas.';

	function cancel() {
		if (confirm(QUESTION)) items = [];
	}

	beforeNavigate((navigation) => {
		if (!items.length) return;
		// Closing the tab: the browser asks with its own words
		if (navigation.type === 'leave' || !confirm(QUESTION)) navigation.cancel();
	});
</script>

<main>
	<h1>Importar arquivo</h1>

	{#if progress}
		<div class="waiting">
			<h2>Lendo {fileName}</h2>
			<div
				class="bar"
				role="progressbar"
				aria-label="Leitura do arquivo"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={Math.round(percent)}
			>
				<div style="width: {percent}%"></div>
			</div>
			<ol>
				{#each steps as step, i (step.id)}
					<li class:current={i === stepIndex} class:pending={i > stepIndex}>
						<span class="mark">
							{#if i < stepIndex}<Check size={22} />
							{:else if i === stepIndex}<LoaderCircle size={22} class="spin" />{/if}
						</span>
						<span>
							{step.label}
							{#if step.id === 'entities' && progress.found}
								<small>Encontrou: {progress.found}</small>
							{:else if step.id === 'files'}
								<small>{progress.done} de {progress.total} prontos</small>
							{:else if step.id === 'scan' && progress.step === 'scan'}
								<small>{progress.done} de {progress.total} páginas prontas</small>
							{:else if step.id === 'transactions' && progress.total}
								<small>{progress.done} de {progress.total} linhas prontas</small>
							{/if}
						</span>
					</li>
				{/each}
			</ol>
			<div class="time">
				<span
					>Tempo: <strong>{clock}</strong>. Costuma levar {several
						? 'alguns segundos por contrato'
						: pdf
							? 'menos de 1 minuto'
							: 'de 1 a 2 minutos'}.</span
				>
				<button class="btn" onclick={stopWaiting}>Cancelar</button>
			</div>
			<p>Nada é gravado agora. Você confere tudo antes. Não feche esta página.</p>
		</div>
	{:else if !items.length}
		<p>
			Escolha uma planilha do Excel, ou um ou mais contratos em PDF. O sistema mostra o que
			entendeu, e você corrige antes de gravar qualquer coisa.
		</p>
		<label
			class="drop"
			class:dragging
			ondragover={(e) => {
				e.preventDefault();
				dragging = true;
			}}
			ondragleave={() => (dragging = false)}
			ondrop={(e) => {
				e.preventDefault();
				dragging = false;
				open(e.dataTransfer?.files);
			}}
		>
			<FileSpreadsheet size={40} />
			<span><strong>Escolher arquivo</strong><br />ou arraste para cá (Excel ou PDF)</span>
			<input
				type="file"
				accept=".xls,.xlsx,.pdf"
				multiple
				onchange={(e) => {
					open(e.currentTarget.files);
					e.currentTarget.value = '';
				}}
			/>
		</label>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
	{:else}
		<p>
			Isto é o que será adicionado de <strong>{fileName}</strong>. Corrija o que estiver errado e
			retire o que não deve entrar.
			{pdf
				? several
					? 'Cada PDF será guardado junto com o seu contrato.'
					: 'O PDF será guardado junto com o contrato.'
				: 'As linhas estão na mesma ordem do Excel.'}
			Nada foi gravado ainda.
		</p>
		{#each warnings as warning, i (i)}<p class="error" role="alert">{warning}</p>{/each}

		{#each shown as section (section.id)}
			{@const limit = limits[section.id] ?? PAGE}
			<section aria-labelledby={section.id}>
				<header>
					<h2 id={section.id}>
						{section.title}:
						{section.count ? `${section.count} para adicionar` : 'nada para adicionar'}
					</h2>
					{#if section.id === 'income' || section.id === 'expense'}
						{@const total = sum(section.rows.filter((i) => !i.removed))}
						<span>
							Soma: <strong>{formatMoney(total)}</strong>
							{#if section.count < section.rows.length}
								· no Excel inteiro: <strong>{formatMoney(sum(section.rows))}</strong>
							{/if}
						</span>
					{/if}
					{#if section.count}
						<button class="btn" onclick={() => setAll(section.rows, true)}>
							<Trash2 size={18} /> Não adicionar nenhum
						</button>
					{:else}
						<button class="btn" onclick={() => setAll(section.rows, false)}>
							<Undo2 size={18} /> Incluir todos
						</button>
					{/if}
				</header>
				<div class="table" role="table" aria-labelledby={section.id}>
					<div class="row head" role="row">
						<span class="line" role="columnheader">{pdf ? 'Página' : 'Linha'}</span>
						{#each section.columns as column (column.key)}
							<span role="columnheader" style="flex: {flex(column)}">
								{column.label}{column.required ? ' *' : ''}
							</span>
						{/each}
						<span class="action" role="columnheader">Retirar</span>
					</div>
					{#each section.rows.slice(0, limit) as item (item.key)}
						{@const match = repeated.get(item.key)}
						<div class="item" class:removed={item.removed}>
							<div class="row" role="row">
								<span class="line" role="cell" title={item.source}>
									<span class="label">{pdf ? 'Página do PDF' : 'Linha do Excel'}</span>{item.row}
								</span>
								{#each section.columns as column (column.key)}
									{@const options = optionsFor(column)}
									{@const wrong = problem(item, column)}
									<div class="cell" class:problem={wrong} role="cell" style="flex: {flex(column)}">
										<span class="label">{column.label}</span>
										{#if options}
											<SelectInput
												bind:value={
													() => item.data[column.key],
													(option) => (item.data[column.key] = option?.id ?? null)
												}
												{options}
												disabled={item.removed}
												aria-label={column.label}
												placeholder={wrong}
											/>
										{:else if column.when && !column.when(item.data)}
											-
										{:else if column.choices}
											<ChoiceInput
												bind:value={
													() => choiceOf(column, item.data)?.label,
													(label) =>
														Object.assign(
															item.data,
															column.choices!.find((c) => c.label === label)?.set
														)
												}
												choices={column.choices}
												disabled={item.removed}
												label={column.label}
											/>
										{:else}
											<CustomInput
												type={column.type}
												bind:value={item.data[column.key]}
												disabled={item.removed}
												aria-label={column.label}
												placeholder={wrong}
											/>
										{/if}
										{#if wrong === 'Nome repetido'}<small>{wrong}</small>{/if}
									</div>
								{/each}
								<div class="action" role="cell">
									{#if item.removed}
										<button class="btn" title="Incluir" onclick={() => include(item)}>
											<Undo2 size={18} /> <span>Incluir</span>
										</button>
									{:else}
										<button class="btn" title="Retirar" onclick={() => (item.removed = true)}>
											<Trash2 size={18} /> <span>Retirar</span>
										</button>
									{/if}
								</div>
							</div>
							{#if item.from}
								<p class="note">
									<FileText size={18} />
									<span>
										{item.from.slice(0, 5).join(' · ')}
										{#if item.from.length > 5}e mais {item.from.length - 5}{/if}
									</span>
								</p>
							{/if}
							{#if repeatedContract(item)}
								<p class="note warning">
									<CircleAlert size={18} />
									<span>
										<strong>Pode ser repetido.</strong> Há outro contrato nesta lista com a mesma empresa,
										o mesmo imóvel e o mesmo início. Se for o mesmo documento, retire um.
									</span>
								</p>
							{/if}
							{#if sameContract(item)}
								{@const existing = sameContract(item)!}
								<p class="note warning">
									<CircleAlert size={18} />
									<span>
										<strong>Pode ser repetido.</strong> No sistema há um contrato desta empresa para
										este imóvel, com início em {formatDate(existing.startDate)}.
										{#if pdf}
											Se for o mesmo, {several ? 'retire daqui' : 'cancele'} e anexe o PDF a ele: em Contratos,
											clique na linha dele. Se for um aditivo ou uma renovação, pode importar.
										{/if}
									</span>
								</p>
							{/if}
							{#each item.quotes ?? [] as { label, text }, i (i)}
								<p class="note" class:warning={!text}>
									{#if text}
										<Check size={18} />
										<span><strong>{label}:</strong> “{text}”</span>
									{:else}
										<CircleAlert size={18} />
										<span><strong>{label}:</strong> confira no PDF, não achei o trecho exato.</span>
									{/if}
								</p>
							{/each}
							{#if match}
								<p class="note" class:warning={!match.exact}>
									{#if match.exact}
										<Check size={18} />
										<span>
											<strong>Já está no sistema:</strong>
											{describeRegistered(match.transaction)}
										</span>
									{:else}
										<CircleAlert size={18} />
										<span>
											<strong>Pode ser repetido.</strong> No sistema há um igual, com outra empresa:
											{describeRegistered(match.transaction)}
										</span>
									{/if}
								</p>
							{:else if isNew(item)}
								{@const rows = usedIn(item)}
								<div class="note new">
									{#if item.sameAs}
										<span>
											Não será cadastrado de novo. Será usado
											<strong>{nameOf(item.table, item.sameAs)}</strong>{typeof item.sameAs ===
											'number'
												? ', que já está no sistema.'
												: ', desta mesma lista.'}
										</span>
									{:else if item.removed}
										<span>
											Não será cadastrado.
											{#if rows}Escolha outro nas linhas do Excel: {rows}.{/if}
										</span>
									{:else}
										<span>
											<strong>{item.data.name}</strong> não está no sistema e será cadastrado.
											{#if rows}Aparece nas linhas do Excel: {rows}.{/if}
										</span>
										<label>
											<span>Já existe com outro nome?</span>
											<span class="choice">
												<SelectInput
													bind:value={() => null as any, (o: any) => o && useOther(item, o.id)}
													options={otherOptions(item)}
													aria-label="Já existe com outro nome?"
													placeholder="Escolher da lista"
												/>
											</span>
										</label>
									{/if}
								</div>
							{/if}
						</div>
					{/each}
				</div>
				{#if section.rows.length > limit}
					<button class="btn" onclick={() => (limits[section.id] = limit + PAGE)}>
						Mostrar mais ({section.rows.length - limit})
					</button>
				{/if}
			</section>
		{/each}

		{#if unused.length}
			<details>
				<summary>Linhas do arquivo que não foram usadas ({unused.length})</summary>
				<ul>
					{#each unused as line, i (i)}<li>{line}</li>{/each}
				</ul>
			</details>
		{/if}

		<footer>
			<div class="summary">
				{#if error}
					<span class="error" role="alert">{error}</span>
				{:else if checked && problems}
					<span class="error" role="alert">
						{problems === 1 ? 'Falta corrigir 1 linha' : `Falta corrigir ${problems} linhas`},
						marcadas em vermelho.
					</span>
				{:else}
					<span>{summary ? `Vai adicionar: ${summary}.` : 'Nada para adicionar.'}</span>
				{/if}
			</div>
			<button class="btn" onclick={cancel}>Cancelar</button>
			<button class="btn btn-primary" disabled={saving || !included.length} onclick={save}>
				{saving ? 'Importando...' : 'Importar'}
			</button>
		</footer>
	{/if}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		padding: 1.5rem 1.5rem 0;
		min-height: 100%;
	}
	h1 {
		font-size: 1.6rem;
	}
	h2 {
		font-size: 1.25rem;
	}
	p {
		margin: 0;
	}
	strong {
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	.error {
		color: var(--danger-color);
		font-weight: 600;
	}

	.drop {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		max-width: 700px;
		padding: 3rem 1.5rem;
		border: 2px dashed var(--border-color-2);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
		text-align: center;
		cursor: pointer;
	}
	.drop:hover,
	.dragging {
		background: var(--bg-color-4);
	}
	.drop:focus-within {
		outline: 2px solid var(--focus-color);
		outline-offset: 2px;
	}
	.drop input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.waiting {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		max-width: 700px;
		padding: 1.5rem;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	.waiting h2 {
		overflow-wrap: anywhere;
	}
	.bar {
		height: 0.9rem;
		overflow: hidden;
		border-radius: 1rem;
		background: var(--bg-color-4);
	}
	.bar div {
		height: 100%;
		border-radius: inherit;
		background: var(--primary-color);
		transition: width 0.6s ease-out;
	}
	ol {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		padding: 0;
		list-style: none;
	}
	ol li {
		display: flex;
		gap: 0.75rem;
		min-height: 1.5rem;
	}
	ol .current {
		color: var(--text-color-2);
		font-weight: 600;
	}
	ol .pending {
		opacity: 0.6;
	}
	ol small {
		display: block;
		font-size: 0.95rem;
		font-weight: 400;
		color: var(--text-color-1);
	}
	.mark {
		flex: 0 0 22px;
		color: var(--success-color);
	}
	.current .mark {
		color: var(--info-color);
	}
	.mark :global(.spin) {
		animation: spin 1.2s linear infinite;
	}
	@media (prefers-reduced-motion: reduce) {
		.mark :global(.spin) {
			animation: none;
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.time {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		font-variant-numeric: tabular-nums;
	}

	section {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
		container-type: inline-size;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		width: 100%;
	}
	header .btn {
		margin-left: auto;
	}
	.table {
		width: 100%;
		overflow: hidden;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	.row {
		display: flex;
	}
	.head {
		background: var(--bg-color-4);
		color: var(--text-color-2);
		font-weight: 600;
	}
	.line {
		display: flex;
		flex: 0 0 4.2rem;
		align-items: center;
		justify-content: center;
		overflow-wrap: anywhere;
		border-right: 1px solid var(--border-color-1);
		font-variant-numeric: tabular-nums;
	}
	.head span {
		min-width: 0;
		padding: 0.6rem 0.5rem;
	}
	.head .line {
		padding: 0;
	}
	.item {
		border-top: 1px solid var(--border-color-1);
	}
	.cell {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-width: 0;
		min-height: 48px;
		padding: 0 0.5rem;
		border-right: 1px solid var(--border-color-1);
		color: var(--text-color-2);
	}
	.cell :global(input) {
		min-height: 44px;
		text-overflow: ellipsis;
	}
	.cell :global(.date-input input.picker) {
		min-height: 0;
	}
	.cell:focus-within {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}
	.cell :global(input:focus-visible) {
		outline: none;
	}
	.problem {
		background: var(--bg-color-error-panel);
	}
	.problem :global(input::placeholder),
	.problem small {
		color: var(--text-color-error-panel);
		opacity: 1;
	}
	.label {
		display: none;
	}
	.action {
		display: flex;
		flex: 0 0 8rem;
		align-items: center;
		justify-content: center;
	}
	.action .btn {
		width: 100%;
		padding: 0.5rem;
		border: none;
		background: transparent;
	}
	.action .btn:hover {
		background: var(--bg-color-4);
	}
	.removed .cell {
		opacity: 0.55;
	}
	.removed .cell :global(input) {
		text-decoration: line-through;
	}
	.note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		padding: 0.25rem 0.75rem 0.6rem;
		color: var(--text-color-2);
	}
	p.note {
		flex-wrap: nowrap;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.note :global(svg) {
		flex-shrink: 0;
		color: var(--success-color);
	}
	.note.warning :global(svg) {
		color: var(--danger-color);
	}
	.note label {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.choice {
		width: 16rem;
		max-width: 100%;
		min-height: 44px;
		padding: 0 0.6rem;
		display: flex;
		align-items: center;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
	}
	.choice :global(> *) {
		flex: 1;
	}

	@container (min-width: 50rem) and (max-width: 60rem) {
		.action {
			flex-basis: 3.5rem;
			overflow: hidden;
		}
		.action span,
		.head .action {
			font-size: 0; /* only the icon; still read aloud */
		}
		.action .btn {
			gap: 0;
		}
		.line {
			flex-basis: 3.4rem;
		}
	}

	/* Not enough room for the columns: each row becomes a card */
	@container (max-width: 50rem) {
		.head {
			display: none;
		}
		.item {
			padding: 0.75rem;
			border-top-width: 3px;
		}
		.item:nth-child(2) {
			border-top: none;
		}
		.row {
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		.cell {
			flex: 1 1 13rem !important;
			padding: 0.35rem 0.6rem;
			border: 1px solid var(--border-color-1);
			border-radius: 0.375rem;
		}
		.label {
			display: block;
			font-size: 0.9rem;
			color: var(--text-color-1);
		}
		.action {
			flex: 1 1 13rem;
		}
		.line {
			flex: 1 1 100%;
			justify-content: flex-start;
			gap: 0.4rem;
			border: none;
			color: var(--text-color-2);
			font-weight: 600;
		}
		.action .btn {
			border: 1px solid var(--border-color-2);
		}
		.note {
			padding: 0.6rem 0 0;
		}
	}

	details {
		padding: 0.5rem 0;
	}
	summary {
		min-height: 44px;
		cursor: pointer;
		font-weight: 600;
	}
	li {
		overflow-wrap: anywhere;
	}
	footer {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin: auto -1.5rem 0;
		padding: 0.75rem 1.5rem;
		border-top: 1px solid var(--border-color-1);
		background: var(--bg-color-2);
	}
	.summary {
		flex: 1 1 16rem;
	}
</style>
