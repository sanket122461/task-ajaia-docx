import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

interface RichEditorWebViewProps {
  documentId: string;
  initialHtml: string;
  readOnly: boolean;
  ownerName: string;
  onChangeHtml: (html: string) => void;
}

export function RichEditorWebView({
  documentId,
  initialHtml,
  readOnly,
  ownerName,
  onChangeHtml,
}: RichEditorWebViewProps) {
  const webViewRef = useRef<WebView>(null);

  const htmlShell = useMemo(() => {
    const encoded = JSON.stringify(initialHtml || '<p></p>');
    return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<style>
  body {
    margin: 0;
    padding: 16px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 16px;
    line-height: 1.65;
    color: #0f172a;
    background: #ffffff;
  }
  #editor {
    min-height: 300px;
    outline: none;
  }
  h1 { font-size: 26px; font-weight: 700; margin: 12px 0 8px; }
  h2 { font-size: 21px; font-weight: 600; margin: 10px 0 6px; }
  h3 { font-size: 18px; font-weight: 600; margin: 8px 0 4px; }
  p { margin: 0 0 10px; }
  ul { padding-left: 22px; margin: 0 0 10px; }
  ol { padding-left: 22px; margin: 0 0 10px; }
</style>
</head>
<body>
  <div id="editor" contenteditable="${readOnly ? 'false' : 'true'}"></div>
  <script>
    const editor = document.getElementById('editor');
    editor.innerHTML = ${encoded};
    editor.addEventListener('input', function() {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'change',
        html: editor.innerHTML
      }));
    });
    window.execDocCommand = function(cmd, val) {
      if (${readOnly ? 'true' : 'false'}) return;
      editor.focus();
      document.execCommand(cmd, false, val || null);
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'change',
        html: editor.innerHTML
      }));
    };
  </script>
</body>
</html>`;
  }, [documentId, readOnly]);

  useEffect(() => {
    if (!webViewRef.current) return;
    const safeHtml = JSON.stringify(initialHtml || '<p></p>');
    webViewRef.current.injectJavaScript(`
      (function() {
        var el = document.getElementById('editor');
        if (el && el.innerHTML !== ${safeHtml}) {
          el.innerHTML = ${safeHtml};
        }
      })();
      true;
    `);
  }, [documentId, initialHtml]);

  const sendCommand = (cmd: string, value?: string) => {
    const valArg = value ? JSON.stringify(value) : 'null';
    webViewRef.current?.injectJavaScript(
      `window.execDocCommand(${JSON.stringify(cmd)}, ${valArg}); true;`
    );
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload?.type === 'change' && typeof payload.html === 'string') {
        onChangeHtml(payload.html);
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View style={styles.container}>
      {readOnly ? (
        <View style={styles.readOnlyBanner}>
          <Text style={styles.readOnlyText}>
            View-only access (Owned by {ownerName}). Editing is disabled.
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.toolbar}
          contentContainerStyle={styles.toolbarContent}
        >
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('formatBlock', '<p>')}>
            <Text style={styles.toolText}>Body</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('formatBlock', '<h1>')}>
            <Text style={styles.toolText}>H1</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('formatBlock', '<h2>')}>
            <Text style={styles.toolText}>H2</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('bold')}>
            <Text style={[styles.toolText, styles.bold]}>B</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('italic')}>
            <Text style={[styles.toolText, styles.italic]}>I</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={() => sendCommand('underline')}>
            <Text style={[styles.toolText, styles.underline]}>U</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.toolBtn}
            onPress={() => sendCommand('insertUnorderedList')}
          >
            <Text style={styles.toolText}>• List</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.toolBtn}
            onPress={() => sendCommand('insertOrderedList')}
          >
            <Text style={styles.toolText}>1. List</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: htmlShell }}
        onMessage={handleMessage}
        style={styles.webview}
        keyboardDisplayRequiresUserAction={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  readOnlyBanner: {
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  readOnlyText: {
    color: '#92400e',
    fontSize: 12,
    fontWeight: '600',
  },
  toolbar: {
    maxHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  toolbarContent: {
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  toolBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  toolText: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '600',
  },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
  webview: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
