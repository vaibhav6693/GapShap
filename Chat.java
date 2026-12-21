import java.net.URI;
import java.net.http.*;
import java.util.concurrent.CompletionStage;
import java.util.regex.*;
import java.util.Scanner;

/** Local protocol console. Sign in with an account created in the web app. */
class Chat implements WebSocket.Listener {
    private final StringBuilder buffer = new StringBuilder();
    static String quote(String value) {
        return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\t", "\\t") + "\"";
    }
    public CompletionStage<?> onText(WebSocket socket, CharSequence part, boolean last) {
        buffer.append(part);
        if (last) {
            System.out.println(buffer);
            buffer.setLength(0);
        }
        socket.request(1);
        return null;
    }
    public static void main(String[] args) throws Exception {
        if (args.length < 1) throw new IllegalArgumentException("Usage: java Chat.java username");
        var console = System.console();
        var scanner = new Scanner(System.in);
        String password = console == null ? scanner.nextLine() : new String(console.readPassword("Password: "));
        var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:4102/api/login"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"name\":" + quote(args[0])
                        + ",\"password\":" + quote(password) + "}")).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        var match = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(response.body());
        if (!match.find()) throw new IllegalStateException("Sign-in failed, HTTP " + response.statusCode());
        var socket = client.newWebSocketBuilder().buildAsync(URI.create("ws://127.0.0.1:4102/chat"), new Chat()).join();
        socket.sendText("{\"room\":\"lounge\",\"token\":" + quote(match.group(1)) + "}", true).join();
        while (scanner.hasNextLine()) {
            String line = scanner.nextLine();
            if (line.equals("/quit")) break;
            socket.sendText("{\"text\":" + quote(line) + "}", true).join();
        }
        socket.sendClose(1000, "bye").join();
    }
}
