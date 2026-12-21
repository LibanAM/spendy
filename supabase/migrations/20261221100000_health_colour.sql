-- Health was a pale blue too close to Transport. Give it a green of its own,
-- unless you already chose a colour for it.
update public.categories set color = '#B7D87C'
where builtin and id = 'health' and color = '#8ECDE6';
