package locale

import "golang.org/x/sys/windows"

func systemLanguage() Language {
	languages, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME)
	if err != nil {
		return ""
	}
	return preferredLanguage(languages)
}

func preferredLanguage(languages []string) Language {
	for _, value := range languages {
		if language := supported(value); language != "" {
			return language
		}
	}
	return ""
}
