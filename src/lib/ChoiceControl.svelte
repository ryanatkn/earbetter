<script lang="ts" generics="T extends string">
	let {
		value = $bindable(),
		options,
		label,
		to_option_label = (option) => option,
		columns = 3,
		disabled = false
	}: {
		/**
		 * One of `options`.
		 */
		value: T;
		options: ReadonlyArray<T>;
		label: string;
		/**
		 * The text each option's button shows.
		 */
		to_option_label?: (option: T) => string;
		/**
		 * How many buttons to a row.
		 */
		columns?: number;
		/**
		 * For when the value has no effect.
		 */
		disabled?: boolean;
	} = $props();

	const id = $props.id();
</script>

<!-- a group, not a label, because clicking a label would press its first button -->
<div class="text-align:center mb_lg" class:disabled role="group" aria-labelledby={id}>
	<div class="title" {id}>{label}</div>
	<div class="options" style:--columns={columns}>
		{#each options as option (option)}
			<button
				type="button"
				class:selected={value === option}
				onclick={() => (value = option)}
				{disabled}
			>
				{to_option_label(option)}
			</button>
		{/each}
	</div>
</div>

<style>
	/* matches the title of a label */
	.title {
		font-weight: 600;
		margin-bottom: var(--space_xs2);
	}
	.disabled .title {
		color: var(--text_disabled);
	}
	.options {
		display: grid;
		grid-template-columns: repeat(var(--columns), 1fr);
		gap: var(--space_xs);
	}
	/* narrow, so the labels fit across the form */
	.options button {
		min-width: 0;
		padding-inline: var(--space_xs);
	}
</style>
