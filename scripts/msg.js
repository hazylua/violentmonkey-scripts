function msg(key, values = {}) {
    const preferred = navigator.languages.flatMap(tag => [tag, tag.split('-')[0]]).find(tag => MESSAGES[tag]);
    for (const locale of [preferred ?? 'en', 'en']) {
        const plural = `${key}_${new Intl.PluralRules(locale).select(values.count)}`;
        const message = MESSAGES[locale][plural] ?? MESSAGES[locale][`${key}_other`] ?? MESSAGES[locale][key];
        if (message) return message.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
    }
    return key;
}
