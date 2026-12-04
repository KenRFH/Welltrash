<table class="kop">
    <tr>
        <td class="logo">@if($logoSrc)<img src="{{ $logoSrc }}" style="width:50px">@endif</td>
        <td class="name">{{ $co['name'] }}</td>
        <td style="width:52%">
            <table class="addr">
                <tr><td>Alamat</td><td>: {{ $co['address'] }}</td></tr>
                <tr><td>Telp</td><td>: {{ $co['phone'] }}</td></tr>
                <tr><td>Mail</td><td>: {{ $co['email'] }}</td></tr>
                <tr><td>Web</td><td>: {{ $co['web'] }}</td></tr>
            </table>
        </td>
    </tr>
</table>
