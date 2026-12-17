package in.yugtools.yuglifepro;

/** An answer that arrives later than the call that asked for it, as JSON (null when there is none). */
public interface JsonCb {
    void done(String json);
}
