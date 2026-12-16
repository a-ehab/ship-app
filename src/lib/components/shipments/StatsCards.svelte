<script lang="ts">
  let { total, draft, finalized }: { total: number; draft: number; finalized: number } = $props()

  const stats = $derived([
    { key: 'total', label: 'Total Shipments', value: total, tone: 'text-foreground' },
    { key: 'draft', label: 'Draft', value: draft, tone: 'text-muted-foreground' },
    { key: 'finalized', label: 'Finalized', value: finalized, tone: 'text-premium' },
  ])
</script>

<!-- A definition list so each number is programmatically tied to its label. -->
<dl class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
  {#each stats as stat (stat.label)}
    <div class="surface p-4">
      <dt class="text-sm text-muted-foreground">{stat.label}</dt>
      <dd data-testid="stats-{stat.key}-value" class="text-2xl font-bold {stat.tone}">{stat.value}</dd>
    </div>
  {/each}
</dl>
